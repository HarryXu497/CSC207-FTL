import type { CallRepository, MessageRepositoryBuilder } from 'src/repository';
import { createMessageRepositoryBuilder } from 'src/repository';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateCallInputData } from './input';
import { CreateCallInteractor } from './interactor';
import type { CreateCallOutputBoundary } from './output';

const callData: CreateCallInputData['callData'] = {
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};
const messageData: CreateCallInputData['messageData'] = [
  {
    role: 'customer',
    content: 'My delivery arrived damaged.',
    createdAt: '2026-11-24T12:01:00.000Z',
  },
];

describe('CreateCallInteractor', () => {
  let callRepo: CallRepository;
  let messageRepoFactory: MessageRepositoryBuilder;
  let interactor: CreateCallInteractor;
  let presenter: CreateCallOutputBoundary;

  beforeEach(() => {
    callRepo = {
      getAllCalls: vi.fn(),
      getCall: vi.fn(),
      addCall: vi.fn().mockResolvedValue('call-1'),
      setCall: vi.fn(),
      deleteCall: vi.fn(),
    };
    messageRepoFactory = vi.fn(createMessageRepositoryBuilder('memory'));
    interactor = new CreateCallInteractor(callRepo, messageRepoFactory);
    presenter = { present: vi.fn(), presentBadRequest: vi.fn() };
  });

  it('creates a call, saves its initial messages, and presents the call id', async () => {
    await interactor.handle({ callData, messageData }, presenter);

    expect(callRepo.addCall).toHaveBeenCalledExactlyOnceWith(callData);
    expect(messageRepoFactory).toHaveBeenCalledExactlyOnceWith('calls', 'call-1');
    expect(await messageRepoFactory('calls', 'call-1').getAllMessages()).toMatchObject(messageData);
    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ callId: 'call-1' });
    expect(presenter.presentBadRequest).not.toHaveBeenCalled();
  });
});
