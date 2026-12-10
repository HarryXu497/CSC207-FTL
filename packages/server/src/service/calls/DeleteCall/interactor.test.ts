import type { Call } from 'src/entities';
import type { AccuracyRepository, SentimentRepository } from 'src/repository';
import { InMemoryCallRepository } from 'src/repository';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteCallInteractor } from './interactor';
import type { DeleteCallOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};

describe('DeleteCallInteractor', () => {
  let callRepo: InMemoryCallRepository;
  let accuracyRepo: AccuracyRepository;
  let sentimentRepo: SentimentRepository;
  let interactor: DeleteCallInteractor;
  let presenter: DeleteCallOutputBoundary;

  beforeEach(() => {
    callRepo = new InMemoryCallRepository([call]);
    accuracyRepo = {
      getAccuracyForCall: vi.fn(),
      setAccuracy: vi.fn(),
      deleteAccuracyForCall: vi.fn(),
    };
    sentimentRepo = {
      getSentimentForCall: vi.fn(),
      setSentiment: vi.fn(),
      deleteSentimentForCall: vi.fn(),
    };
    interactor = new DeleteCallInteractor(callRepo, accuracyRepo, sentimentRepo);
    presenter = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };
  });

  it('deletes the call and its saved analyses before presenting success', async () => {
    await interactor.handle({ callId: call.id }, presenter);

    expect(await callRepo.getAllCalls()).toEqual([]);
    expect(accuracyRepo.deleteAccuracyForCall).toHaveBeenCalledExactlyOnceWith(call.id);
    expect(sentimentRepo.deleteSentimentForCall).toHaveBeenCalledExactlyOnceWith(call.id);
    expect(presenter.present).toHaveBeenCalledExactlyOnceWith();
  });

  it('does not delete analyses when the call does not exist', async () => {
    await interactor.handle({ callId: 'missing-call' }, presenter);

    expect(accuracyRepo.deleteAccuracyForCall).not.toHaveBeenCalled();
    expect(sentimentRepo.deleteSentimentForCall).not.toHaveBeenCalled();
    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Call with id missing-call not found.',
    );
    expect(presenter.present).not.toHaveBeenCalled();
  });
});
