/**
 * Test File for the class in FirestoreBranchRepository.ts
 *
 * Uses a fake Firestore connection to check branch writes and debrief persistence.
 * The transaction-retry test simulates a conflict; it does not use a real database.
 *
 * USE: npx vitest run FirestoreBranchRepository.test.ts
 */

import { InvalidBranchPointError } from 'src/errors';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Firebase } from '../utils';
import { FirestoreBranchRepository } from './FirestoreBranchRepository';

const opening = {
  role: 'customer',
  content: 'Customer opening',
  createdAt: '2026-01-01T12:00:00.000Z',
};
const agentReply = {
  role: 'agent',
  content: 'Original agent reply',
  createdAt: '2026-01-01T12:01:00.000Z',
};
const laterTurn = {
  role: 'customer',
  content: 'Later customer turn',
  createdAt: '2026-01-01T12:02:00.000Z',
};

function mockFirestore() {
  const writes: Record<string, unknown>[] = [];
  const docs = [opening, agentReply, laterTurn].map((message) => ({ data: () => message }));
  const source = {
    get: async () => ({
      exists: true,
      data: () => ({
        customerName: 'Priya',
        topic: 'Damaged delivery',
        createdAt: opening.createdAt,
      }),
    }),
    collection: () => ({ orderBy: () => ({ get: async () => ({ size: docs.length, docs }) }) }),
  };
  const target = { id: 'new-branch', collection: () => ({ doc: () => ({}) }) };
  const batch = vi.fn(() => ({
    set: (_ref: unknown, data: Record<string, unknown>) => {
      writes.push(data);
    },
    commit: async () => [],
  }));
  const db = {
    collection: (name: string) => ({ doc: () => (name === 'calls' ? source : target) }),
    batch,
  };
  vi.spyOn(Firebase, 'getInstance').mockReturnValue(
    db as unknown as ReturnType<typeof Firebase.getInstance>,
  );
  return { writes, batch };
}

afterEach(() => {
  vi.restoreAllMocks();
});

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('FirestoreBranchRepository', () => {
  it.each([
    [1, [opening]],
    [2, [opening, agentReply]],
    [0, []],
  ] as const)('copies only the messages before index %i', async (index, prefix) => {
    const { writes } = mockFirestore();
    const repository = new FirestoreBranchRepository();

    expect(await repository.createBranchFromCall('call-1', index)).toBe('new-branch');
    expect(writes).toEqual([
      {
        customerName: 'Priya',
        topic: 'Damaged delivery',
        createdAt: expect.any(String),
        parentId: 'call-1',
        branchIndex: index,
      },
      ...prefix,
    ]);
  });

  it('rejects an invalid cut before starting a write batch', async () => {
    const { writes, batch } = mockFirestore();
    const repository = new FirestoreBranchRepository();

    await expect(repository.createBranchFromCall('call-1', 3)).rejects.toBeInstanceOf(
      InvalidBranchPointError,
    );
    expect(batch).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('returns the winning debrief after a transaction retry without overwriting it', async () => {
    const candidate = {
      version: 1 as const,
      problem: 'Damaged delivery',
      goal: null,
      knownFacts: [],
      unknowns: ['Order number'],
      unverifiedClaims: [],
    };

    const winner = {
      ...candidate,
      goal: 'Existing saved goal',
    };

    const ref = {};
    const firstUpdate = vi.fn();
    const retryUpdate = vi.fn();

    type Transaction = Parameters<
      Parameters<
        ReturnType<typeof Firebase.getInstance>['runTransaction']
      >[0]
    >[0];

    const db = {
      collection: () => ({
        doc: () => ref,
      }),

      runTransaction: async (
        work: (transaction: Transaction) => Promise<unknown>,
      ) => {
        await work({
          get: async () => ({
            exists: true,
            data: () => ({}),
          }),
          update: firstUpdate,
        } as unknown as Transaction);

      // Simulate the first transaction losing its commit to another request.
      // The retry now sees that request's saved debrief and must return it without updating.
        return work({
          get: async () => ({
            exists: true,
            data: () => ({ customerDebrief: winner }),
          }),
          update: retryUpdate,
        } as unknown as Transaction);
      },
    };

    vi.spyOn(Firebase, 'getInstance').mockReturnValue(
      db as unknown as ReturnType<typeof Firebase.getInstance>,
    );

    const repository = new FirestoreBranchRepository();

    await expect(
      repository.setCustomerDebriefIfAbsent('branch-1', candidate),
    ).resolves.toEqual(winner);

    expect(firstUpdate).toHaveBeenCalledExactlyOnceWith(ref, {
      customerDebrief: candidate,
    });

    expect(retryUpdate).not.toHaveBeenCalled();
  });
});
