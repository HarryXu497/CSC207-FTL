import type { Branch, Call } from 'src/entities';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
} from 'src/repository';
import { describe, expect, it, vi } from 'vitest';
import { GetBranchInteractor } from './interactor';
import type { GetBranchOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const branch: Branch = { ...call, id: 'branch-1', parentId: call.id, branchIndex: 0 };

describe('GetBranchInteractor', () => {
  const createInteractor = () => {
    const calls = new InMemoryCallRepository([call]);
    const branches = new InMemoryBranchRepository(calls, createMessageRepositoryBuilder('memory'), [
      branch,
    ]);
    return new GetBranchInteractor(branches);
  };

  it('presents the requested branch', async () => {
    const interactor = createInteractor();
    const presenter: GetBranchOutputBoundary = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };

    await interactor.handle({ branchId: branch.id }, presenter);

    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ branch });
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
  });

  it('presents not found when the branch does not exist', async () => {
    const interactor = createInteractor();
    const presenter: GetBranchOutputBoundary = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };

    await interactor.handle({ branchId: 'missing-branch' }, presenter);

    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Branch with id missing-branch not found.',
    );
    expect(presenter.present).not.toHaveBeenCalled();
  });
});
