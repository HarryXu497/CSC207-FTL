import type { Call } from '@recall/server/entities';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from './api';
import CalendarIcon from './assets/calendar-blank.svg?react';
import DownloadIcon from './assets/download-simple.svg?react';
import NavBar from './components/NavBar';

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
}

function formatDate(dateStr: string): string | null {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function CallsPage() {
  const [calls, setCalls] = useState<Call[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Fetch saved calls on entry or explicit retry, and cancel the request on navigation.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await api.listCalls(controller.signal);
        if ('error' in response) throw new Error(response.error.message);
        if (controller.signal.aborted) return;
        setCalls(response.calls);
      } catch (error) {
        if (controller.signal.aborted) return;
        setError(error instanceof Error ? error.message : 'Could not load calls.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setError(null);
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  return (
    <main className="min-h-screen w-full">
      <NavBar />
      <div className="mx-auto max-w-3xl px-8 py-8">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold font-[Montserrat]">Calls</h1>
            <p className="mt-1 text-sm text-secondary">
              Pick a call to review the conversation, then practice a better response.
            </p>
          </div>
          <Link
            to="/calls/new"
            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-inverse shrink-0 transition-opacity hover:opacity-80"
          >
            <DownloadIcon width={14} height={14} />
            Import call
          </Link>
        </header>

        {loading && (
          <p role="status" className="text-sm text-secondary">
            Loading calls…
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-lg border border-accent-red bg-card p-4 text-sm">
            <p>{error}</p>
            <button type="button" onClick={retry} className="mt-2 font-medium underline">
              Try again
            </button>
          </div>
        )}

        {!loading && !error && calls.length === 0 && (
          <p className="rounded-lg border border-border bg-card p-6 text-sm text-secondary">
            No calls yet. Import a conversation to get started.
          </p>
        )}

        {!loading && !error && calls.length > 0 && (
          <ul className="flex flex-col gap-3">
            {calls.map((call) => {
              const formatted = formatDate(call.createdAt);
              return (
                <li key={call.id} className="card rounded-xl px-4 py-3 flex items-center gap-4">
                  <div className="flex items-center justify-center rounded-full bg-base w-10 h-10 text-sm font-semibold shrink-0">
                    {getInitials(call.customerName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{call.topic}</p>
                    <p className="text-sm text-secondary truncate">{call.customerName}</p>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-secondary shrink-0">
                    <CalendarIcon width={14} height={14} />
                    {formatted ? (
                      <time dateTime={call.createdAt}>{formatted.replace(',', ' ·')}</time>
                    ) : (
                      <span className="italic">No date recorded</span>
                    )}
                  </div>
                  <Link
                    to={`/calls/${encodeURIComponent(call.id)}`}
                    className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-inverse shrink-0 transition-opacity hover:opacity-80"
                  >
                    Practice
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
