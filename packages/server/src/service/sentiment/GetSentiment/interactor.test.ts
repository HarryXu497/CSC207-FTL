/**
 * Tests for GetSentimentInteractor.
 * Uses fake storage responses without loading models or starting an HTTP server.
 *
 * USE: npx vitest run service/sentiment/GetSentiment/interactor.test.ts
 */

import type { MessageSentiment } from 'src/entities';
import type { SentimentRepository } from 'src/repository';
import { describe, expect, it, vi } from 'vitest';
import { GetSentimentInteractor } from './interactor';
import type { GetSentimentOutputBoundary } from './output';

const saved: MessageSentiment[] = [
  { messageId: 'message-1', result: { ok: false, reason: 'empty' } },
];

/** Creates a fake repository whose saved result can be controlled by each test. */
function setup() {
  const get = vi.fn<SentimentRepository['getSentimentForCall']>();
  const repo: SentimentRepository = {
    getSentimentForCall: get,
    setSentiment: vi.fn(),
    deleteSentimentForCall: vi.fn(),
  };
  const presenter: GetSentimentOutputBoundary = {
    present: vi.fn(),
    presentNotFound: vi.fn(),
    presentServiceUnavailable: vi.fn(),
  };
  return { get, repo, presenter, interactor: new GetSentimentInteractor(repo) };
}

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('GetSentimentInteractor', () => {
  it.each([
    { name: 'stored message results', result: saved },
    { name: 'a saved empty transcript', result: [] },
  ])('presents $name without changing storage', async ({ result }) => {
    const { get, repo, presenter, interactor } = setup();
    get.mockResolvedValueOnce(result);

    await interactor.handle({ id: 'call-1', target: 'call' }, presenter);

    expect(get).toHaveBeenCalledExactlyOnceWith('call-1');
    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ messageSentiments: result });
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
    expect(repo.setSentiment).not.toHaveBeenCalled();
    expect(repo.deleteSentimentForCall).not.toHaveBeenCalled();
  });

  it('reports that a branch has not been analyzed when storage returns null', async () => {
    const { get, presenter, interactor } = setup();
    get.mockResolvedValueOnce(null);

    await interactor.handle({ id: 'branch-1', target: 'branch' }, presenter);

    expect(get).toHaveBeenCalledExactlyOnceWith('branch-1');
    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Branch branch-1 has not been analyzed for sentiment yet.',
    );
    expect(presenter.present).not.toHaveBeenCalled();
  });

  it('propagates storage failures instead of reporting a missing analysis', async () => {
    const { get, presenter, interactor } = setup();
    const error = new Error('Storage unavailable');
    get.mockRejectedValueOnce(error);

    await expect(interactor.handle({ id: 'call-1', target: 'call' }, presenter)).rejects.toBe(
      error,
    );

    expect(presenter.present).not.toHaveBeenCalled();
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
  });
});
