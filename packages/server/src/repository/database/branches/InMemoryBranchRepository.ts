/**
 * In memory implementation of the data layer
 */
import { getBranchPrefixLength, type Branch, type CustomerDebrief } from 'src/entities';
import { NotFoundError } from 'src/errors';
import type { CallRepository } from '../calls/CallRepository';
import type { MessageRepositoryBuilder } from '../messages/MessageRepositoryFactory';
import type { BranchRepository } from './BranchRepository';

/** Demo rows */
const SEED: Branch[] = [
  {
    id: 'branch-2001',
    customerName: 'Priya Raman',
    topic: 'Damaged delivery, replacement refused',
    createdAt: '2026-09-26T14:12:00.000Z',
    parentId: 'call-1001',
    branchIndex: 3,
  },
  {
    id: 'branch-2002',
    customerName: 'Dana Olofsson',
    topic: 'Account lockout before a deadline',
    createdAt: '2026-09-28T16:05:00.000Z',
    parentId: 'call-1002',
    branchIndex: 2,
  },
];

export class InMemoryBranchRepository implements BranchRepository {
  private readonly branches = new Map<string, Branch>();

  constructor(
    private readonly callRepo: CallRepository,
    private readonly messageRepoBuilder: MessageRepositoryBuilder,
    seed: Branch[] = SEED,
  ) {
    for (const branch of seed) {
      this.branches.set(branch.id, branch);
    }
  }

  async getAllBranchesOfCall(callId: string): Promise<Branch[]> {
    return [...this.branches.values()]
      .filter((b) => b.parentId === callId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getBranch(branchId: string): Promise<Branch> {
    const branch = this.branches.get(branchId);
    if (!branch) {
      throw new NotFoundError('Branch', branchId);
    }
    return branch;
  }

  async createBranchFromCall(callId: string, branchIndex: number): Promise<string> {
    const call = await this.callRepo.getCall(callId);

    const callMessages = await this.messageRepoBuilder('calls', callId).getAllMessages();
    const prefixLength = getBranchPrefixLength(branchIndex, callMessages.length);

    const id = crypto.randomUUID();
    this.branches.set(id, {
      ...call,
      id,
      createdAt: new Date().toISOString(),
      parentId: callId,
      branchIndex,
    });

    const messagesToCopy = callMessages.slice(0, prefixLength);
    await this.messageRepoBuilder('branches', id).addMessages(
      messagesToCopy.map(({ id: _, ...msg }) => msg),
    );

    return id;
  }

  /**
   * Saves the customer's debrief in memory if the branch does not have one yet.
   *
   * @param branchId - The id of the branch receiving the debrief
   * @param debrief - The validated candidate to save
   * @returns a copy of the debrief that is stored on the branch
   * @throws If the branch does not exist.
   */
  async setCustomerDebriefIfAbsent(
    branchId: string,
    debrief: CustomerDebrief,
  ): Promise<CustomerDebrief> {
    const branch = this.branches.get(branchId);
    if (!branch) throw new NotFoundError('Branch', branchId);

    if (branch.customerDebrief === null || branch.customerDebrief === undefined) {
      // copy debrief before storing so changes to the caller's object do not change the saved debrief.
      const saved = structuredClone(debrief);
      this.branches.set(branchId, { ...branch, customerDebrief: saved });
      // Return another copy so the caller does not receive the stored object itself
      return structuredClone(saved);
    }

    return structuredClone(branch.customerDebrief);
  }

  async setBranch(branch: Branch): Promise<void> {
    this.branches.set(branch.id, branch);
  }

  async deleteBranch(branchId: string): Promise<void> {
    this.branches.delete(branchId);
  }
}
