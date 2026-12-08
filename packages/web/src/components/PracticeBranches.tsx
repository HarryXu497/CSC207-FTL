import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Branch } from '@recall/server/entities';
import { api } from '../api';
import ReloadIcon from '../assets/arrows-counter-clockwise.svg?react';

interface PracticeBranchesProps {
  /** The call whose practice branches are listed. */
  callId: string;
  /** The branch being viewed, if any; it is highlighted and marked as the current page. */
  currentBranchId?: string;
  /** Use the compact, scrollable layout for a sidebar instead of the full-width grid. */
  sidebar?: boolean;
}

/**
 * Lists a call's saved practice branches, newest first, as links to each branch.
 *
 * Shown on the Call Analysis page and beside an open branch. The refresh button
 * reloads the list, for example after a teammate creates a branch.
 */
export default function PracticeBranches({
  callId,
  currentBranchId,
  sidebar = false,
}: PracticeBranchesProps) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Bumped by the refresh button; changing it re-runs the loading effect.
  const [attempt, setAttempt] = useState(0);
  // Reload this call's saved branches on entry or refresh, showing the newest first.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const { branches } = await api.listBranches(callId, controller.signal);
        if (controller.signal.aborted) return;
        setBranches(
          [...branches].sort(
            (left, right) =>
              right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id),
          ),
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        setError(error instanceof Error ? error.message : 'Could not load practice branches.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [callId, attempt]);

  /** Clears any error and loads the branch list again. */
  function refresh() {
    setError(null);
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  const content = (
    <section aria-labelledby="practice-branches-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="practice-branches-heading" className="text-xl font-semibold">
          Practice branches
        </h2>
        <button
          type="button"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh practice branches"
          className="text-sm font-medium underline disabled:opacity-50"
        >
          <ReloadIcon width={14} height={14} />
        </button>
      </div>
      {loading && <p role="status">Loading practice branches…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && branches.length === 0 && (
        <p className="text-secondary">
          No practice branches yet. Choose an agent reply below to try a different response.
        </p>
      )}
      {!loading && !error && branches.length > 0 && (
        <ul
          className={`grid gap-3 ${sidebar ? 'grid-cols-3 lg:grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-3'}`}
        >
          {branches.map((branch) => (
            <li key={branch.id}>
              <Link
                to={`/calls/${encodeURIComponent(callId)}/branch/${encodeURIComponent(branch.id)}`}
                aria-current={branch.id === currentBranchId ? 'page' : undefined}
                className={`block rounded-lg border bg-card p-4 hover:border-accent-blue focus-visible:outline-2 focus-visible:outline-accent-blue ${branch.id === currentBranchId ? 'border-accent-blue' : 'border-tertiary'}`}
              >
                <span className="font-medium">Practice from message {branch.branchIndex + 1}</span>
                <time dateTime={branch.createdAt} className="mt-1 block text-sm text-secondary">
                  {new Date(branch.createdAt).toLocaleString()}
                </time>
                <span className="mt-2 block text-sm text-score-ok">
                  {branch.id === currentBranchId ? 'Current practice' : 'Open practice →'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return sidebar ? (
    <div className="max-h-72 overflow-y-auto rounded-lg border border-tertiary bg-card p-4">
      {content}
    </div>
  ) : (
    content
  );
}
