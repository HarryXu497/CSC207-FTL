import type { Response } from 'express';
import type { Message, WithError } from 'src/entities';
import { describe, expect, it, vi } from 'vitest';
import type { SimulateMessageOutputData } from './output';
import { SimulateMessagePresenter } from './presenter';

/** A stand-in Express response that records the status and JSON body. */
function fakeResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

function presenterFor(res: ReturnType<typeof fakeResponse>) {
  return new SimulateMessagePresenter(
    res as unknown as Response<WithError<SimulateMessageOutputData>>,
  );
}

const message: Message = {
  id: 'customer-reply',
  role: 'customer',
  content: 'Thanks, that helps.',
  createdAt: '2026-11-23T12:01:00.000Z',
};

describe('SimulateMessagePresenter', () => {
  it('answers 201 with the saved message', () => {
    const res = fakeResponse();

    presenterFor(res).present({ message });

    expect(res.status).toHaveBeenCalledExactlyOnceWith(201);
    expect(res.json).toHaveBeenCalledExactlyOnceWith({ message });
  });

  it.each([
    ['presentBadRequest', 400],
    ['presentNotFound', 404],
    ['presentConflict', 409],
  ] as const)('%s answers %i with the error message', (method, status) => {
    const res = fakeResponse();

    presenterFor(res)[method]('Something went wrong.');

    expect(res.status).toHaveBeenCalledExactlyOnceWith(status);
    expect(res.json).toHaveBeenCalledExactlyOnceWith({
      error: { message: 'Something went wrong.' },
    });
  });

  it('answers 503 when simulation is turned off', () => {
    const res = fakeResponse();

    presenterFor(res).presentServiceUnavailable();

    expect(res.status).toHaveBeenCalledExactlyOnceWith(503);
    expect(res.json).toHaveBeenCalledExactlyOnceWith({
      error: { message: 'Simulation is not available.' },
    });
  });
});
