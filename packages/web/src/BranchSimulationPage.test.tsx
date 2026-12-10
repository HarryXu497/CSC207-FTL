// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import type { Call, Message } from '@recall/server/entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import BranchSimulationPage from './BranchSimulationPage';

vi.mock('./api', () => ({
  api: { getCall: vi.fn(), getCallMessages: vi.fn(), createBranch: vi.fn() },
}));

const getCall = vi.mocked(api.getCall);
const getCallMessages = vi.mocked(api.getCallMessages);
const createBranch = vi.mocked(api.createBranch);

const call: Call = {
  id: 'call-1',
  customerName: 'Priya',
  topic: 'Damaged delivery',
  createdAt: '2026-01-01T12:00:00.000Z',
};

const messages: Message[] = [
  ['m1', 'customer', 'My lamp arrived broken.', '12:00:00'],
  ['m2', 'agent', 'Sorry to hear that.', '12:00:30'],
  ['m3', 'customer', 'Can I get a refund?', '12:01:05'],
  ['m4', 'agent', 'Refunds take 30 days.', '12:02:00'],
  ['m5', 'customer', 'That is too long.', '12:02:40'],
].map(([id, role, content, time]) => ({
  id: id!,
  role: role as Message['role'],
  content: content!,
  createdAt: `2026-01-01T${time}.000Z`,
}));

/** Stands in for the branch page, so the test can see where it navigated. */
function OpenedBranch() {
  const { branchId } = useParams();
  return <p>Opened {branchId}</p>;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function render() {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/calls/call-1/branch/new']}>
        <Routes>
          <Route path="/calls/:callId/branch/new" element={<BranchSimulationPage />} />
          <Route path="/calls/:callId/branch/:branchId" element={<OpenedBranch />} />
        </Routes>
      </MemoryRouter>,
    ),
  );
}

function select() {
  return container.querySelector('select')!;
}

async function choose(index: number) {
  await act(async () => {
    select().value = String(index);
    select().dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('BranchSimulationPage', () => {
  beforeEach(() => {
    getCall.mockResolvedValue({ call });
    getCallMessages.mockResolvedValue({ messages });
  });

  it('selects the latest agent reply and previews the messages before it', async () => {
    await render();

    expect(container.querySelector('h1')?.textContent).toBe(call.topic);
    expect(select().value).toBe('3');
    expect(select().options[3]!.textContent).toBe('4. 2:00 · Agent');
    expect(container.textContent).toContain('Can I get a refund?');
    expect(container.textContent).not.toContain('Refunds take 30 days.');
  });

  it('updates the preview when another message is chosen', async () => {
    await render();

    await choose(1);

    expect(container.textContent).toContain('My lamp arrived broken.');
    expect(container.textContent).not.toContain('Can I get a refund?');
  });

  it('starts with a blank conversation when the first message is chosen', async () => {
    await render();

    await choose(0);

    expect(container.textContent).toContain('Practice starts with a blank conversation.');
  });

  it('creates the branch at the chosen message and opens it', async () => {
    createBranch.mockResolvedValue({
      branch: { ...call, id: 'branch-9', parentId: call.id, branchIndex: 1 },
    });
    await render();

    await choose(1);
    const form = container.querySelector('form')!;
    await act(async () => form.requestSubmit());

    expect(createBranch).toHaveBeenCalledExactlyOnceWith('call-1', { branchIndex: 1 });
    expect(container.textContent).toBe('Opened branch-9');
  });

  it('shows an error and stays on the page if the branch cannot be created', async () => {
    createBranch.mockRejectedValue(new Error('Could not create the branch.'));
    await render();

    const form = container.querySelector('form')!;
    await act(async () => form.requestSubmit());

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not create the branch.',
    );
    expect(container.querySelector('button')?.disabled).toBe(false);
  });

  it('shows an error when the call cannot be loaded', async () => {
    getCall.mockResolvedValue({ error: { message: 'Call call-1 not found.' } });
    await render();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Call call-1 not found.');
  });

  it('asks for a transcript when the call has no messages', async () => {
    getCallMessages.mockResolvedValue({ messages: [] });
    await render();

    expect(container.textContent).toContain('This call needs a transcript');
    expect(container.querySelector('form')).toBeNull();
  });
});
