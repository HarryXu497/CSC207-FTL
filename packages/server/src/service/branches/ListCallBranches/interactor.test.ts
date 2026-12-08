import type { Branch, Call } from 'src/entities';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
} from 'src/repository';
import { describe, expect, it, vi } from 'vitest';
import { ListCallBranchesInteractor } from './interactor';
import type { ListCallBranchesOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const branch: Branch = { ...call, id: 'branch-1', parentId: call.id, branchIndex: 0 };

describe('ListCallBranchesInteractor', () => {
  it('presents the branches for an existing call', async () => {
    const calls = new InMemoryCallRepository([call]);
    const branches = new InMemoryBranchRepository(calls, createMessageRepositoryBuilder('memory'), [
      branch,
    ]);
    const interactor = new ListCallBranchesInteractor(calls, branches);
    const presenter: ListCallBranchesOutputBoundary = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };

    await interactor.handle({ callId: call.id }, presenter);

    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ branches: [branch] });
  });

  it('reports a missing call without querying its branches', async () => {
    const calls = new InMemoryCallRepository([]);
    const branches = new InMemoryBranchRepository(calls, createMessageRepositoryBuilder('memory'), [
      branch,
    ]);
    const getBranches = vi.spyOn(branches, 'getAllBranchesOfCall');
    const interactor = new ListCallBranchesInteractor(calls, branches);
    const presenter: ListCallBranchesOutputBoundary = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };

    await interactor.handle({ callId: 'missing-call' }, presenter);

    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Call with id missing-call not found.',
    );
    expect(getBranches).not.toHaveBeenCalled();
    expect(presenter.present).not.toHaveBeenCalled();
  });
});
