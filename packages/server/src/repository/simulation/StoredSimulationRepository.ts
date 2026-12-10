/**
 * This file contains the repository that generates and saves simulation replies.
 *
 * Loads the selected branch's conversation, initializes its customer debrief
 * when needed, and supplies the saved debrief to the reply generator.
 */

import type { Message } from 'src/entities';
import { SimulationConflictError } from 'src/errors';
import type { BranchRepository, MessageRepositoryBuilder } from '../database';
import { validateCustomerDebrief, type CustomerDebriefGenerator } from './CustomerDebriefGenerator';
import type { SimulationGenerator } from './SimulationGenerator';
import type { SimulationRepository, SimulationTarget } from './SimulationRepository';

/**
 * A class that coordinates simulation generation using the persisted branch data.
 *
 * Existing branches without a debrief are initialized when first used.
 * Branches with a saved debrief reuse it.
 *
 * Attributes:
 * -pendingReplies: promises shared by overlapping requests for the same branch and agent turn
 * -branchRepo: reads branch metadata and saves a debrief only when one is absent
 * -messageRepoFactory: provides access to the selected branch's stored messages
 * -generator: generates the next customer reply from the debrief and history
 * -debriefGenerator: creates the customer's starting debrief from the scenario
 */
export class StoredSimulationRepository implements SimulationRepository {
  // Sharing promises avoids duplicate generation within this repository instance.
  // Persistence checks still handle competing requests from other server instances.
  private readonly pendingReplies = new Map<string, Promise<Message>>();

  constructor(
    private readonly branchRepo: BranchRepository,
    private readonly messageRepoFactory: MessageRepositoryBuilder,
    private readonly generator: SimulationGenerator,
    private readonly debriefGenerator: CustomerDebriefGenerator,
  ) {}

  /**
   * Generates and saves a customer reply for a particular agent turn.
   *
   * Overlapping requests with the same target and expected message share a
   * promise. The entry is removed after success or failure so failures can retry.
   *
   * @param target - The original call id and selected branch id
   * @param expectedLastMessageId - The saved agent message this reply should answer
   * @returns the saved customer message
   */
  simulateCustomerReply(target: SimulationTarget, expectedLastMessageId: string): Promise<Message> {
    const key = JSON.stringify([target.callId, target.branchId, expectedLastMessageId]);
    const pending = this.pendingReplies.get(key);
    if (pending) return pending;

    const reply = this.generateAndSave(target, expectedLastMessageId).finally(() => {
      this.pendingReplies.delete(key);
    });
    this.pendingReplies.set(key, reply);
    return reply;
  }

  /**
   * Loads the branch context, prepares its debrief, and generates a saved reply.
   *
   * Debrief creation uses only the copied conversation prefix (messages before branch point). Reply generation
   * uses the full current branch history so it can respond to later messages.
   *
   * @param target - The original call id and selected branch id
   * @param expectedLastMessageId - The agent message that must still be last
   * @returns the saved customer message, including its generated id
   * @throws SimulationConflictError if the target, conversation prefix, or expected turn is invalid.
   * @throws LlmOutputError if the debrief or generated reply fails validation.
   */
  private async generateAndSave(
    { callId, branchId }: SimulationTarget,
    expectedLastMessageId: string,
  ): Promise<Message> {
    const branch = await this.branchRepo.getBranch(branchId);

    if (branch.parentId !== callId) {
      throw new SimulationConflictError('The branch does not belong to this call.');
    }

    const messages = this.messageRepoFactory('branches', branchId);
    const history = await messages.getAllMessages();
    const latest = history.at(-1);

    if (!latest || latest.id !== expectedLastMessageId || latest.role !== 'agent') {
      throw new SimulationConflictError('The branch must end with the expected agent message.');
    }

    // Older branches may not have a debrief. Initialize them when simulation is first requested.
    let debrief = branch.customerDebrief;

    if (debrief === null || debrief === undefined) {
      if (
        !Number.isInteger(branch.branchIndex) ||
        branch.branchIndex < 0 ||
        branch.branchIndex >= history.length
      ) {
        throw new SimulationConflictError('The branch has an invalid conversation prefix.');
      }

      const candidate = validateCustomerDebrief(
        await this.debriefGenerator.generate({
          scenario: {
            customerName: branch.customerName,
            topic: branch.topic,
          },
          // Branch creation copied exactly the messages before this index.
          // Later practice turns must not change the customer's starting situation.
          history: history.slice(0, branch.branchIndex),
        }),
      );

      // Another request may have saved first. Use the stored winner, not necessarily our candidate.
      debrief = await this.branchRepo.setCustomerDebriefIfAbsent(branchId, candidate);
    }

    const content = await this.generator.generate({
      scenario: {
        customerName: branch.customerName,
        topic: branch.topic,
      },
      // Saved data is also validated before being passed to the reply model.
      debrief: validateCustomerDebrief(debrief),
      // The current history lets the customer respond to information introduced after branching.
      history,
    });

    const reply: Omit<Message, 'id'> = {
      role: 'customer',
      content,
      // Keep the reply after its agent turn, even if that turn has a future timestamp.
      createdAt: new Date(Math.max(Date.now(), Date.parse(latest.createdAt) + 1)).toISOString(),
    };
    const id = await messages.addMessageIfLastMatches(reply, expectedLastMessageId);

    if (id === null) {
      throw new SimulationConflictError('The conversation changed while generating the reply.');
    }

    return { id, ...reply };
  }
}
