// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import type { Branch } from '@recall/server/entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import PracticeBranches from './PracticeBranches';

vi.mock('../api', () => ({ api: { listBranches: vi.fn() } }));
// The tests do not load SVG files as components, so stand in an empty icon.
vi.mock('../assets/arrows-counter-clockwise.svg?react', () => ({ default: () => null }));

const listBranches = vi.mocked(api.listBranches);

function branch(id: string, branchIndex: number, createdAt: string): Branch {
  return {
    id,
    parentId: 'call-1',
    branchIndex,
    customerName: 'Priya',
    topic: 'Damaged delivery',
    createdAt,
  };
}

const older = branch('branch-old', 1, '2026-01-01T12:00:00.000Z');
const newer = branch('branch-new', 3, '2026-01-02T12:00:00.000Z');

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

async function render(currentBranchId?: string) {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <PracticeBranches callId="call-1" currentBranchId={currentBranchId} />
      </MemoryRouter>,
    ),
  );
}

function links() {
  return [...container.querySelectorAll('a')];
}

describe('PracticeBranches', () => {
  it('lists saved branches newest first, linking to each one', async () => {
    listBranches.mockResolvedValue({ branches: [older, newer] });
    await render();

    expect(listBranches).toHaveBeenCalledWith('call-1', expect.any(AbortSignal));
    expect(links().map((link) => link.getAttribute('href'))).toEqual([
      '/calls/call-1/branch/branch-new',
      '/calls/call-1/branch/branch-old',
    ]);
    expect(links()[0]!.textContent).toContain('Practice from message 4');
  });

  it('marks the branch being viewed', async () => {
    listBranches.mockResolvedValue({ branches: [older, newer] });
    await render(older.id);

    const current = links().find((link) => link.getAttribute('aria-current') === 'page');
    expect(current?.getAttribute('href')).toBe('/calls/call-1/branch/branch-old');
    expect(current?.textContent).toContain('Current practice');
  });

  it('explains how to start when there are no branches', async () => {
    listBranches.mockResolvedValue({ branches: [] });
    await render();

    expect(container.textContent).toContain('No practice branches yet.');
    expect(links()).toHaveLength(0);
  });

  it('shows a load error, then recovers on refresh', async () => {
    listBranches.mockRejectedValueOnce(new Error('Could not reach the server.'));
    await render();

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Could not reach the server.',
    );

    listBranches.mockResolvedValueOnce({ branches: [newer] });
    const refresh = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Refresh practice branches"]',
    )!;
    await act(async () => refresh.click());

    expect(listBranches).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(links()).toHaveLength(1);
  });
});
