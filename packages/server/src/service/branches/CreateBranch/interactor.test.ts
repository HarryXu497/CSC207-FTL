import type { Call, Message } from 'src/entities';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
} from 'src/repository';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateBranchInteractor } from './interactor';
import type { CreateBranchOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const callMessages: Omit<Message, 'id'>[] = [
  { role: 'customer', content: 'My package arrived damaged.', createdAt: call.createdAt },
  { role: 'agent', content: 'I can help with that.', createdAt: '2026-11-24T12:01:00.000Z' },
  {
    role: 'customer',
    content: 'I would like a replacement.',
    createdAt: '2026-11-24T12:02:00.000Z',
  },
];

describe('CreateBranchInteractor', () => {
  let calls: InMemoryCallRepository;
  let factory: ReturnType<typeof createMessageRepositoryBuilder>;
  let branches: InMemoryBranchRepository;
  let interactor: CreateBranchInteractor;
  let presenter: CreateBranchOutputBoundary;

  beforeEach(() => {
    calls = new InMemoryCallRepository([call]);
    factory = createMessageRepositoryBuilder('memory');
    branches = new InMemoryBranchRepository(calls, factory, []);
    interactor = new CreateBranchInteractor(calls, branches);
    presenter = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };
  });

  it('creates a branch with only the call history before the selected reply', async () => {
    await factory('calls', call.id).addMessages(callMessages);

    await interactor.handle({ callId: call.id, branchIndex: 1 }, presenter);

    expect(presenter.present).toHaveBeenCalledOnce();
    const [{ branch }] = vi.mocked(presenter.present).mock.calls[0]!;
    expect(branch).toMatchObject({
      customerName: call.customerName,
      topic: call.topic,
      parentId: call.id,
      branchIndex: 1,
    });
    expect(await factory('branches', branch.id).getAllMessages()).toMatchObject([callMessages[0]]);
    expect(await factory('calls', call.id).getAllMessages()).toMatchObject(callMessages);
  });

  it('reports a missing parent call without creating a branch', async () => {
    await interactor.handle({ callId: 'missing-call', branchIndex: 0 }, presenter);

    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Call not found: missing-call',
    );
    expect(await branches.getAllBranchesOfCall('missing-call')).toEqual([]);
    expect(presenter.present).not.toHaveBeenCalled();
  });

  it('rejects a branch point outside the call history', async () => {
    await factory('calls', call.id).addMessages(callMessages);

    await interactor.handle({ callId: call.id, branchIndex: callMessages.length }, presenter);

    expect(presenter.presentBadRequest).toHaveBeenCalledOnce();
    expect(presenter.present).not.toHaveBeenCalled();
    expect(await branches.getAllBranchesOfCall(call.id)).toEqual([]);
  });
});
