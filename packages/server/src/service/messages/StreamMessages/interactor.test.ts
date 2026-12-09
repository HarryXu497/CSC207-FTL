/**
 * Tests for StreamMessagesInteractor.
 *
 * Run with: npx vitest run StreamMessages/interactor.test.ts
 */

import { describe, expect, it, vi } from 'vitest';
import type { Message } from 'src/entities';
import {
  InMemoryBranchRepository,
  InMemoryCallRepository,
  InMemoryMessageRepository,
  type MessageRepositoryBuilder,
} from 'src/repository';
import { StreamMessagesInteractor } from './interactor';
import type { StreamMessagesOutputBoundary } from './output';

/**
 * Creates test repositories and a fake presenter without opening an HTTP connection.
 */
function setup() {
  const repository = new InMemoryMessageRepository([]);
  const unsubscribe = vi.fn();
  const subscribe = vi.spyOn(repository, 'subscribe').mockReturnValue(unsubscribe);

  const factory = vi.fn<MessageRepositoryBuilder>().mockReturnValue(repository);
  const calls = new InMemoryCallRepository([
    {
      id: 'call-1',
      customerName: 'Priya',
      topic: 'Account issue',
      createdAt: '2026-01-01T12:00:00.000Z',
    },
  ]);
  const branches = new InMemoryBranchRepository(calls, factory, []);

  const presenter: StreamMessagesOutputBoundary = {
    start: vi.fn(),
    present: vi.fn(),
    presentBadRequest: vi.fn(),
    presentNotFound: vi.fn(),
  };

  return {
    subscribe,
    factory,
    presenter,
    unsubscribe,
    interactor: new StreamMessagesInteractor(calls, branches, factory),
  };
}

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('StreamMessagesInteractor', () => {
  it('starts the presenter before subscribing and forwards each message update', async () => {
    const { subscribe, factory, presenter, unsubscribe, interactor } = setup();

    subscribe.mockImplementation((callback) => {
      // A repository could send an update immediately when subscribing.
      expect(presenter.start).toHaveBeenCalledTimes(1);
      callback([]);
      return unsubscribe;
    });

    await interactor.handle({ callId: 'call-1' }, presenter);

    const message: Message = {
      id: 'message-1',
      role: 'customer',
      content: 'I need help with my account.',
      createdAt: '2026-01-01T12:00:00.000Z',
    };

    // Send another update through the callback registered by the interactor.
    const callback = subscribe.mock.calls[0]![0];
    callback([message]);

    expect(factory).toHaveBeenCalledExactlyOnceWith('calls', 'call-1');
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(presenter.present).toHaveBeenCalledTimes(2);
    expect(presenter.present).toHaveBeenNthCalledWith(1, { messages: [] });
    expect(presenter.present).toHaveBeenNthCalledWith(2, {
      messages: [message],
    });
  });

  it('returns the repository unsubscribe function without calling it early', async () => {
    const { interactor, presenter, unsubscribe } = setup();

    const cleanup = await interactor.handle({ callId: 'call-1' }, presenter);

    expect(cleanup).toBe(unsubscribe);
    expect(unsubscribe).not.toHaveBeenCalled();

    if (cleanup === null) throw new Error('Expected an unsubscribe function.');
    cleanup();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
