import type { Call } from 'src/entities';
import { InMemoryCallRepository } from 'src/repository';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetCallInteractor } from './interactor';
import type { GetCallOutputBoundary } from './output';

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-11-24T12:00:00.000Z',
};

describe('GetCallInteractor', () => {
  let interactor: GetCallInteractor;
  let presenter: GetCallOutputBoundary;

  beforeEach(() => {
    interactor = new GetCallInteractor(new InMemoryCallRepository([call]));
    presenter = {
      present: vi.fn(),
      presentNotFound: vi.fn(),
      presentBadRequest: vi.fn(),
    };
  });

  it('presents the requested call', async () => {
    await interactor.handle({ callId: call.id }, presenter);

    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ call });
    expect(presenter.presentNotFound).not.toHaveBeenCalled();
  });

  it('presents not found when the call does not exist', async () => {
    await interactor.handle({ callId: 'missing-call' }, presenter);

    expect(presenter.presentNotFound).toHaveBeenCalledExactlyOnceWith(
      'Call not found: missing-call',
    );
    expect(presenter.present).not.toHaveBeenCalled();
  });
});
