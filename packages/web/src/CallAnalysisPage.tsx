import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import Conversation from './components/Conversation';
import NavBar from './components/NavBar';
import PracticeBranches from './components/PracticeBranches';
import PracticeAccuracyPanel from './components/PracticeAccuracyPanel';
import type { Call, Message, MessageSentiment, SentimentScore } from '@recall/server/entities';
import { api, ApiError } from './api';
import type { AccuracyResponse } from './api';
import { useMessageStream } from './useMessageStream';
import { accuracyVerdictsByMessageId } from './accuracyVerdicts';
import type { StoredBranchAnalysis } from './useStoredBranchAnalysis';

export default function CallAnalysisPage() {
  const { callId } = useParams();
  return callId ? (
    <CallDetails key={callId} callId={callId} />
  ) : (
    <p role="alert">Call not found.</p>
  );
}

function CallDetails({ callId }: { callId: string }) {
  const navigate = useNavigate();
  const active = useRef(false);
  const [branchingMessageId, setBranchingMessageId] = useState<string | null>(null);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [call, setCall] = useState<Call | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sentiments, setSentiments] = useState<MessageSentiment[]>([]);
  const [sentimentError, setSentimentError] = useState<string | null>(null);
  const [accuracy, setAccuracy] = useState<AccuracyResponse | null>(null);
  const [accuracyFailure, setAccuracyFailure] = useState<{
    revision: string;
    message: string;
  } | null>(null);
  const [accuracyAnalyzing, setAccuracyAnalyzing] = useState(false);
  const streamError = useMessageStream({ callId, enabled: call !== null, onMessages: setMessages });
  const revision = JSON.stringify(messages.map((message) => message.id));
  const accuracyError = accuracyFailure?.revision === revision ? accuracyFailure.message : null;
  const analyzedAccuracyRevision = accuracy?.accuracy.messageIds
    ? JSON.stringify(accuracy.accuracy.messageIds)
    : null;
  const accuracyLoading =
    messages.length > 0 &&
    !accuracyAnalyzing &&
    analyzedAccuracyRevision !== revision &&
    accuracyError === null;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  // Resolve the selected message ID to a branch index, then open its separate practice history.
  async function startBranch(messageId: string) {
    if (branchingMessageId !== null) return;
    const branchIndex = messages.findIndex((message) => message.id === messageId);
    if (branchIndex === -1) {
      setBranchError('This response is no longer available. Reload the call and try again.');
      return;
    }
    setBranchingMessageId(messageId);
    setBranchError(null);
    try {
      const { branch } = await api.createBranch(callId, { branchIndex });
      if (active.current) {
        await navigate(
          `/calls/${encodeURIComponent(callId)}/branch/${encodeURIComponent(branch.id)}`,
        );
      }
    } catch (error) {
      if (!active.current) return;
      setBranchError(
        error instanceof ApiError && (error.status === 400 || error.status === 404)
          ? 'This response is no longer available. Reload the call and try again.'
          : error instanceof Error
            ? error.message
            : 'Could not create a practice branch.',
      );
    } finally {
      if (active.current) setBranchingMessageId(null);
    }
  }

  // Conversation matches scores by message ID; failed results leave messages unscored.
  const sentimentMap = useMemo(() => {
    const scores = new Map<string, SentimentScore>();
    for (const { messageId, result } of sentiments) {
      if (result.ok) scores.set(messageId, result.sentiment);
    }
    return scores;
  }, [sentiments]);

  const accuracyVerdictByMessageId = useMemo(
    () => accuracyVerdictsByMessageId(messages, accuracy?.accuracy),
    [accuracy, messages],
  );
  const accuracyAnalysis: StoredBranchAnalysis<AccuracyResponse> = {
    data: accuracy,
    loading: accuracyLoading,
    analyzing: accuracyAnalyzing,
    error: accuracyError,
    analyzedRevision: analyzedAccuracyRevision,
    analyze: analyzeAccuracy,
  };

  async function analyzeAccuracy() {
    if (accuracyLoading || accuracyAnalyzing) return;
    setAccuracyAnalyzing(true);
    setAccuracyFailure(null);
    try {
      const response = await api.analyzeCallAccuracy(callId);
      if (!active.current) return;
      setAccuracy(response);
    } catch (error) {
      if (!active.current) return;
      setAccuracyFailure({
        revision,
        message:
          error instanceof ApiError && error.status === 503
            ? 'Accuracy analysis is unavailable.'
            : error instanceof Error
              ? error.message
              : 'Could not analyze accuracy.',
      });
    } finally {
      if (active.current) setAccuracyAnalyzing(false);
    }
  }

  // Load the original call and transcript before enabling live message updates.
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const [details, transcript] = await Promise.all([
          api.getCall(callId, controller.signal),
          api.getCallMessages(callId, controller.signal),
        ]);
        if ('error' in details) throw new Error(details.error.message);
        if (controller.signal.aborted) return;
        setCall(details.call);
        setMessages(transcript.messages);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : 'Could not load this call.');
      }
    }
    void load();
    return () => controller.abort();
  }, [callId]);

  // Load sentiment separately so an unavailable analysis does not hide the transcript.
  useEffect(() => {
    if (messages.length === 0) return;

    const controller = new AbortController();
    async function load() {
      try {
        const saved = await api.getCallSentiment(callId, controller.signal).catch(() => null);
        const savedSentiments = saved && !('error' in saved) ? saved.messageSentiments : [];
        // A live call keeps adding messages, so re-analyze when the saved result is missing any.
        const isCurrent = messages.every((m) => savedSentiments.some((s) => s.messageId === m.id));

        let sentiments = savedSentiments;
        if (!isCurrent) {
          const response = await api.analyzeCallSentiment(callId, controller.signal);
          if ('error' in response) {
            throw new Error(response.error.message);
          }
          sentiments = response.messageSentiments;
        }

        if (controller.signal.aborted) return;
        setSentiments(sentiments);
        setSentimentError(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setSentimentError(
          error instanceof ApiError && error.status === 503
            ? 'Sentiment analysis is unavailable.'
            : error instanceof Error
              ? error.message
              : 'Could not load sentiment.',
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [callId, messages]);

  // Load accuracy for the saved transcript and re-analyze when live messages make it stale.
  useEffect(() => {
    if (messages.length === 0) return;

    const controller = new AbortController();
    async function load() {
      try {
        let saved: AccuracyResponse | null;
        try {
          saved = await api.getCallAccuracy(callId, controller.signal);
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) {
            saved = null;
          } else {
            throw error;
          }
        }

        const analyzedMessageIds = saved?.accuracy.messageIds;
        const isCurrent =
          analyzedMessageIds?.length === messages.length &&
          analyzedMessageIds.every((id, index) => id === messages[index]?.id);
        if (!isCurrent) setAccuracyAnalyzing(true);
        const response = isCurrent
          ? saved
          : await api.analyzeCallAccuracy(callId, controller.signal);

        if (controller.signal.aborted) return;
        setAccuracy(response);
        setAccuracyFailure(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setAccuracyFailure({
          revision,
          message:
            error instanceof ApiError && error.status === 503
              ? 'Accuracy analysis is unavailable.'
              : error instanceof Error
                ? error.message
                : 'Could not load accuracy.',
        });
      } finally {
        if (!controller.signal.aborted) {
          setAccuracyAnalyzing(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [callId, messages, revision]);

  return (
    <main className="min-h-screen w-full">
      <NavBar />
      <div className="mx-auto max-w-screen-2xl px-2 py-6">
        <Link to="/calls" className="text-sm font-medium underline">
          ← All calls
        </Link>
        {loadError && (
          <p role="alert" className="mt-4">
            {loadError}
          </p>
        )}
        {!call && !loadError && (
          <p role="status" className="mt-4">
            Loading call…
          </p>
        )}
        {call && (
          <>
            <header className="my-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-secondary">Original call</p>
                <h1 className="mt-1 text-3xl font-bold font-[Montserrat]">{call.topic}</h1>
                <p className="mt-2 text-secondary">
                  {call.customerName} ·{' '}
                  <time dateTime={call.createdAt}>{new Date(call.createdAt).toLocaleString()}</time>
                </p>
              </div>
            </header>
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
              <div>
                {streamError && (
                  <p role="status" className="mb-3 text-secondary">
                    {streamError}
                  </p>
                )}
                {sentimentError && (
                  <p role="status" className="mb-3 text-secondary">
                    {sentimentError}
                  </p>
                )}
                {accuracyError && (
                  <p role="status" className="mb-3 text-secondary">
                    {accuracyError}
                  </p>
                )}
                {branchError && (
                  <p role="alert" className="mb-3">
                    {branchError}
                  </p>
                )}
                {messages.length === 0 ? (
                  <p className="rounded-lg border border-tertiary bg-card p-6">
                    No messages were saved for this call.
                  </p>
                ) : (
                  <Conversation
                    messages={messages}
                    sentimentMap={sentimentMap}
                    accuracyVerdictByMessageId={accuracyVerdictByMessageId}
                    title="Conversation"
                    onBranch={startBranch}
                    branchingMessageId={branchingMessageId}
                  />
                )}
              </div>
              <aside className="space-y-4">
                <PracticeBranches callId={callId} sidebar />
                <PracticeAccuracyPanel
                  messages={messages}
                  revision={revision}
                  analysis={accuracyAnalysis}
                />
              </aside>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
