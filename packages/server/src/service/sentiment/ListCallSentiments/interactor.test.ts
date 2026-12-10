/**
 * Tests for ListCallSentimentsInteractor.
 * Uses in-memory storage and a fake analyzer, so no sentiment models are loaded.
 *
 * Run with: npx vitest run service/sentiment/ListCallSentiments/interactor.test.ts
 */

import type { Branch, Call, Message } from 'src/entities';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
  type SentimentAnalyzer,
  type SentimentRepository,
} from 'src/repository';
import { describe, expect, it, vi } from 'vitest';
import { ListCallSentimentsInteractor } from './interactor';
import type { ListCallSentimentsOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-01-01T12:00:00.000Z',
};
const branch: Branch = { ...call, id: 'branch-1', parentId: call.id, branchIndex: 0 };
const messages: Omit<Message, 'id'>[] = [
  { role: 'customer', content: 'My lamp arrived damaged.', createdAt: call.createdAt },
  { role: 'agent', content: ' ', createdAt: '2026-01-01T12:01:00.000Z' },
];
const targets = [
  { id: call.id, target: 'call', collection: 'calls', label: 'Call' },
  { id: branch.id, target: 'branch', collection: 'branches', label: 'Branch' },
] as const;

/** Creates fresh storage and fake analysis for each test. */
function setup() {
  const calls = new InMemoryCallRepository([call]);
  const factory = vi.fn(createMessageRepositoryBuilder('memory'));
  const branches = new InMemoryBranchRepository(calls, factory, [branch]);
  const analyze = vi.fn<SentimentAnalyzer['handle']>().mockResolvedValue([
    {
      ok: true,
      sentiment: {
        score: -0.6,
        intensity: 0.5,
        emotions: [{ label: 'sadness', score: 0.8 }],
        highConfidence: true,
        ambiguity: 0,
        disagreement: 0.1,
      },
    },
    { ok: false, reason: 'empty' },
  ]);
  const save = vi.fn<SentimentRepository['setSentiment']>().mockResolvedValue(undefined);
  const repo: SentimentRepository = {
    getSentimentForCall: vi.fn(),
    setSentiment: save,
    deleteSentimentForCall: vi.fn(),
  };
  const presenter: ListCallSentimentsOutputBoundary = {
    present: vi.fn(),
    presentNotFound: vi.fn(),
    presentBadRequest: vi.fn(),
    presentServiceUnavailable: vi.fn(),
  };

  return {
    calls,
    factory,
    analyze,
    save,
    presenter,
    interactor: new ListCallSentimentsInteractor(
      calls,
      branches,
      factory,
      { handle: analyze },
      repo,
    ),
  };
}

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('ListCallSentimentsInteractor', () => {
  it.each(targets)(
    'analyzes the selected $target and saves results with their message ids',
    async (input) => {
      const { factory, analyze, save, presenter, interactor } = setup();
      await factory(input.collection, input.id).addMessages(messages);
      const stored = await factory(input.collection, input.id).getAllMessages();
      factory.mockClear();

      // Saving must finish before the presenter reports success.
      save.mockImplementation(async () => {
        expect(presenter.present).not.toHaveBeenCalled();
      });
      await interactor.handle({ id: input.id, target: input.target }, presenter);

      expect(factory).toHaveBeenCalledExactlyOnceWith(input.collection, input.id);
      expect(analyze).toHaveBeenCalledExactlyOnceWith({
        messages: messages.map(({ content }) => content),
      });
      const results = await analyze.mock.results[0]!.value;
      const expected = stored.map((message, index) => ({
        messageId: message.id,
        result: results[index],
      }));
      expect(save).toHaveBeenCalledExactlyOnceWith(input.id, expected);
      expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ messageSentiments: expected });
      expect(presenter.presentNotFound).not.toHaveBeenCalled();
    },
  );

  it.each(targets)(
    'reports a missing $target without loading messages or running analysis',
    async (input) => {
      const { factory, analyze, save, presenter, interactor } = setup();

      await interactor.handle({ id: 'missing', target: input.target }, presenter);

      expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
        `${input.label} with id missing not found.`,
      );
      expect(factory).not.toHaveBeenCalled();
      expect(analyze).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(presenter.present).not.toHaveBeenCalled();
    },
  );

  it('propagates analysis failures without saving or presenting success', async () => {
    const { analyze, save, presenter, interactor } = setup();
    const error = new Error('Model unavailable');
    analyze.mockRejectedValueOnce(error);

    await expect(interactor.handle({ id: call.id, target: 'call' }, presenter)).rejects.toBe(error);

    expect(save).not.toHaveBeenCalled();
    expect(presenter.present).not.toHaveBeenCalled();
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
  });

  it('propagates storage failures without presenting success', async () => {
    const { save, presenter, interactor } = setup();
    const error = new Error('Storage unavailable');
    save.mockRejectedValueOnce(error);

    await expect(interactor.handle({ id: call.id, target: 'call' }, presenter)).rejects.toBe(error);

    expect(presenter.present).not.toHaveBeenCalled();
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
  });
});
