import type { Call } from 'src/entities';
import { InMemoryCallRepository } from 'src/repository';
import { describe, expect, it, vi } from 'vitest';
import { ListCallsInteractor } from './interactor';
import type { ListCallsOutputBoundary } from './output';

const calls: Call[] = [
  {
    id: 'call-1',
    customerName: 'Priya',
    topic: 'Damaged delivery',
    createdAt: '2026-11-24T12:00:00.000Z',
  },
  {
    id: 'call-2',
    customerName: 'Dana',
    topic: 'Account access',
    createdAt: '2026-11-25T12:00:00.000Z',
  },
];

describe('ListCallsInteractor', () => {
  it('presents all calls returned by the repository', async () => {
    const interactor = new ListCallsInteractor(new InMemoryCallRepository(calls));
    const presenter: ListCallsOutputBoundary = { present: vi.fn() };

    await interactor.handle(presenter);

    expect(presenter.present).toHaveBeenCalledExactlyOnceWith({ calls: [calls[1], calls[0]] });
  });
});
