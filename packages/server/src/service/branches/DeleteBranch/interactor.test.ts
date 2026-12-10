import type { Branch, Call } from 'src/entities';
import type { AccuracyRepository, SentimentRepository } from 'src/repository';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
} from 'src/repository';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteBranchInteractor } from './interactor';
import type { DeleteBranchOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const branch: Branch = { ...call, id: 'branch-1', parentId: call.id, branchIndex: 0 };

describe('DeleteBranchInteractor', () => {
  let branches: InMemoryBranchRepository;
  let accuracyRepo: AccuracyRepository;
  let sentimentRepo: SentimentRepository;
  let interactor: DeleteBranchInteractor;
  let presenter: DeleteBranchOutputBoundary;

  beforeEach(() => {
    const calls = new InMemoryCallRepository([call]);
    branches = new InMemoryBranchRepository(calls, createMessageRepositoryBuilder('memory'), [
      branch,
    ]);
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
    interactor = new DeleteBranchInteractor(branches, accuracyRepo, sentimentRepo);
    presenter = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };
  });

  it('deletes the branch and its saved analyses before presenting success', async () => {
    await interactor.handle({ branchId: branch.id }, presenter);

    expect(await branches.getAllBranchesOfCall(call.id)).toEqual([]);
    expect(accuracyRepo.deleteAccuracyForCall).toHaveBeenCalledExactlyOnceWith(branch.id);
    expect(sentimentRepo.deleteSentimentForCall).toHaveBeenCalledExactlyOnceWith(branch.id);
    expect(presenter.present).toHaveBeenCalledExactlyOnceWith();
  });

  it('does not delete analyses when the branch does not exist', async () => {
    await interactor.handle({ branchId: 'missing-branch' }, presenter);

    expect(accuracyRepo.deleteAccuracyForCall).not.toHaveBeenCalled();
    expect(sentimentRepo.deleteSentimentForCall).not.toHaveBeenCalled();
    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Branch with id missing-branch not found.',
    );
    expect(presenter.present).not.toHaveBeenCalled();
  });
});
