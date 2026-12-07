/**
 * Test File for the class in StoredSimulationRepository.ts
 *
 * Uses in-memory repositories and fake generators to check persistence,
 * debrief reuse, conversation boundaries, and competing requests.
 *
 * USE: npx vitest run StoredSimulationRepository.test.ts
 */

import type { Call, CustomerDebrief, Message } from 'src/entities';
import { SimulationConflictError } from 'src/errors';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createMessageRepositoryBuilder,
  InMemoryCallRepository,
  InMemoryBranchRepository,
  type MessageRepository,
  type MessageRepositoryBuilder,
} from '../database';
import type { CustomerDebriefGenerator } from './CustomerDebriefGenerator';
import type { SimulationGenerator } from './SimulationGenerator';
import { StoredSimulationRepository } from './StoredSimulationRepository';

const debrief: CustomerDebrief = {
  version: 1,
  problem: 'The delivery arrived damaged.',
  goal: null,
  knownFacts: ['The customer reports a damaged delivery.'],
  unknowns: ['Order number', 'Requested resolution'],
  unverifiedClaims: [],
};

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const target = { callId: call.id, branchId: 'branch-1' };
const replyText = 'My order number is 123.';
const agentMessage: Omit<Message, 'id'> = {
  role: 'agent',
  content: 'What is your order number?',
  createdAt: '2099-01-01T12:00:00.000Z',
};

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('StoredSimulationRepository', () => {
  let messages: MessageRepository;
  let originalMessages: MessageRepository;
  let expectedLastMessageId: string;
  let generate: ReturnType<typeof vi.fn<SimulationGenerator['generate']>>;
  let repository: StoredSimulationRepository;
  let branches: InMemoryBranchRepository;
  let factory: MessageRepositoryBuilder;
  let generateDebrief: ReturnType<
    typeof vi.fn<CustomerDebriefGenerator['generate']>
  >;

  beforeEach(async () => {
    const calls = new InMemoryCallRepository([call]);
    factory = createMessageRepositoryBuilder('memory');

    branches = new InMemoryBranchRepository(calls, factory, [
      {
        ...call,
        id: target.branchId,
        parentId: call.id,
        branchIndex: 0,
      },
    ]);

    generateDebrief = vi
      .fn<CustomerDebriefGenerator['generate']>()
      .mockResolvedValue(debrief);
    messages = factory('branches', target.branchId);
    originalMessages = factory('calls', call.id);
    await originalMessages.addMessage({ ...agentMessage, content: 'Original transcript.' });
    expectedLastMessageId = await messages.addMessage(agentMessage);
    generate = vi.fn<SimulationGenerator['generate']>().mockResolvedValue(replyText);
    repository = new StoredSimulationRepository(
      branches,
      factory,
      { generate },
      { generate: generateDebrief },
    );
  });

  it('shares overlapping requests for an agent turn and saves one reply without changing the original call', async () => {
    const history = await messages.getAllMessages();
    const original = await originalMessages.getAllMessages();
    let finish!: (text: string) => void;
    let started!: () => void;
    const generating = new Promise<void>((resolve) => {
      started = resolve;
    });
    generate.mockImplementationOnce(() => {
      started();
      return new Promise<string>((resolve) => {
        finish = resolve;
      });
    });

    const first = repository.simulateCustomerReply(target, expectedLastMessageId);
    await generating;
    const second = repository.simulateCustomerReply(target, expectedLastMessageId);
    finish(replyText);
    const [reply, duplicate] = await Promise.all([first, second]);

    expect(generate).toHaveBeenCalledExactlyOnceWith({ debrief, history });
    expect(duplicate).toEqual(reply);
    expect(reply).toEqual({
      id: expect.any(String),
      role: 'customer',
      content: replyText,
      createdAt: expect.any(String),
    });
    expect(Date.parse(reply.createdAt)).toBeGreaterThan(Date.parse(agentMessage.createdAt));
    expect(await messages.getAllMessages()).toEqual([...history, reply]);
    expect(await originalMessages.getAllMessages()).toEqual(original);
    await expect(
      repository.simulateCustomerReply(target, expectedLastMessageId),
    ).rejects.toBeInstanceOf(SimulationConflictError);
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('lets the same agent turn retry after a shared generation fails', async () => {
    const before = await messages.getAllMessages();
    const failure = new Error('Model unavailable');
    generate.mockRejectedValueOnce(failure);

    const first = repository.simulateCustomerReply(target, expectedLastMessageId);
    const second = repository.simulateCustomerReply(target, expectedLastMessageId);
    await Promise.all([expect(first).rejects.toBe(failure), expect(second).rejects.toBe(failure)]);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await messages.getAllMessages()).toEqual(before);

    const reply = await repository.simulateCustomerReply(target, expectedLastMessageId);
    expect(reply).toMatchObject({ role: 'customer', content: replyText });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(await messages.getAllMessages()).toEqual([...before, reply]);
  });

  it('rejects a stale expected message before calling the generator', async () => {
    const before = await messages.getAllMessages();

    await expect(
      repository.simulateCustomerReply(target, 'old-agent-message'),
    ).rejects.toBeInstanceOf(SimulationConflictError);

    expect(generate).not.toHaveBeenCalled();
    expect(await messages.getAllMessages()).toEqual(before);
  });

  it('discards the generated reply when a new message arrives during generation', async () => {
    generate.mockImplementationOnce(async () => {
      await messages.addMessage({
        ...agentMessage,
        content: 'Let me clarify my question.',
        createdAt: '2099-01-01T12:01:00.000Z',
      });
      return replyText;
    });

    await expect(
      repository.simulateCustomerReply(target, expectedLastMessageId),
    ).rejects.toBeInstanceOf(SimulationConflictError);

    const saved = await messages.getAllMessages();
    expect(saved).toHaveLength(2);
    expect(saved.every((message) => message.role === 'agent')).toBe(true);
    expect(saved[1]?.content).toBe('Let me clarify my question.');
  });

  it('initializes an existing branch using only its copied prefix', async () => {
    const branch = await branches.getBranch(target.branchId);

    await branches.setBranch({ ...branch, branchIndex: 1 });

    await messages.addMessage({
      role: 'customer',
      content: 'The delivery arrived damaged.',
      createdAt: '2026-01-01T12:00:00.000Z',
    });

    const history = await messages.getAllMessages();

    await repository.simulateCustomerReply(target, expectedLastMessageId);

    expect(generateDebrief).toHaveBeenCalledExactlyOnceWith({
      scenario: {
        customerName: call.customerName,
        topic: call.topic,
      },
      history: history.slice(0, 1),
    });

    expect(JSON.stringify(generateDebrief.mock.calls)).not.toContain(
      'Original transcript.',
    );

    expect(JSON.stringify(generateDebrief.mock.calls)).not.toContain(
      agentMessage.content,
    );

    expect(
      (await branches.getBranch(target.branchId)).customerDebrief,
    ).toEqual(debrief);
  });

  it('reuses the saved debrief after reopening through a new repository instance', async () => {
    await repository.simulateCustomerReply(target, expectedLastMessageId);

    const nextId = await messages.addMessage({
      ...agentMessage,
      content: 'I can check the delivery.',
      createdAt: '2099-01-01T12:02:00.000Z',
    });

    const reopened = new StoredSimulationRepository(
      branches,
      factory,
      { generate },
      { generate: generateDebrief },
    );

    await reopened.simulateCustomerReply(target, nextId);

    expect(generateDebrief).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[1]![0].debrief).toEqual(debrief);

    expect(
      generate.mock.calls[1]![0].history.at(-1)?.content,
    ).toBe('I can check the delivery.');
  });

  it('uses one stable debrief across competing repository instances', async () => {
    let release!: () => void;

    const bothStarted = new Promise<void>((resolve) => {
      release = resolve;
    });

    let started = 0;

    generateDebrief.mockImplementation(async () => {
      const candidate = {
        ...debrief,
        goal: `Candidate ${++started}`,
      };

      if (started === 2) release();

      await bothStarted;
      return candidate;
    });

    const competing = new StoredSimulationRepository(
      branches,
      factory,
      { generate },
      { generate: generateDebrief },
    );

    const results = await Promise.allSettled([
      repository.simulateCustomerReply(target, expectedLastMessageId),
      competing.simulateCustomerReply(target, expectedLastMessageId),
    ]);

    const saved = (
      await branches.getBranch(target.branchId)
    ).customerDebrief;

    expect(saved).toBeDefined();
    expect(generateDebrief).toHaveBeenCalledTimes(2);
    expect(generate).toHaveBeenCalledTimes(2);

    for (const [input] of generate.mock.calls) {
      expect(input.debrief).toEqual(saved);
    }

    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);

    const rejected = results.find(
      (result) => result.status === 'rejected',
    );

    expect(
      rejected?.status === 'rejected' && rejected.reason,
    ).toBeInstanceOf(SimulationConflictError);

    expect(
      (await messages.getAllMessages()).filter(
        (message) => message.role === 'customer',
      ),
    ).toHaveLength(1);
  });

  it('does not save a debrief or reply when initialization fails, and allows retry', async () => {
    generateDebrief.mockRejectedValueOnce(new Error('Invalid debrief'));

    await expect(
      repository.simulateCustomerReply(target, expectedLastMessageId),
    ).rejects.toThrow('Invalid debrief');

    expect(
      (await branches.getBranch(target.branchId)).customerDebrief,
    ).toBeUndefined();

    expect(generate).not.toHaveBeenCalled();

    await repository.simulateCustomerReply(target, expectedLastMessageId);

    expect(
      (await branches.getBranch(target.branchId)).customerDebrief,
    ).toEqual(debrief);
  });

});
