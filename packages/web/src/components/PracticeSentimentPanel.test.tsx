// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import type { Message, MessageSentiment, SentimentScore } from '@recall/server/entities';
import type { ListCallSentimentsOutputData } from '@recall/server/service';
import { describe, expect, it, vi } from 'vitest';
import type { StoredBranchAnalysis } from '../useStoredBranchAnalysis';
import PracticeSentimentPanel from './PracticeSentimentPanel';

function message(id: string, role: Message['role']): Message {
  return { id, role, content: id, createdAt: '2026-01-01T12:00:00.000Z' };
}

function scored(messageId: string, score: number): MessageSentiment {
  const sentiment: SentimentScore = {
    score,
    intensity: 0.5,
    emotions: [],
    highConfidence: true,
    ambiguity: 0,
    disagreement: 0,
  };
  return { messageId, result: { ok: true, sentiment } };
}

function analysis(
  overrides: Partial<StoredBranchAnalysis<ListCallSentimentsOutputData>> = {},
): StoredBranchAnalysis<ListCallSentimentsOutputData> {
  return {
    data: null,
    loading: false,
    analyzing: false,
    error: null,
    analyzedRevision: null,
    analyze: vi.fn(),
    ...overrides,
  };
}

function render(messages: Message[], state: StoredBranchAnalysis<ListCallSentimentsOutputData>) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <PracticeSentimentPanel messages={messages} analysis={state} />,
  );
  return container;
}

function analyzeButton(container: HTMLElement) {
  return [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Analyze sentiment',
  )!;
}

const messages = [
  message('customer-1', 'customer'),
  message('agent-1', 'agent'),
  message('customer-2', 'customer'),
];

describe('PracticeSentimentPanel', () => {
  it('summarizes the saved result and shows the latest customer score', () => {
    const container = render(
      messages,
      analysis({
        data: {
          messageSentiments: [
            scored('customer-1', -0.6),
            { messageId: 'agent-1', result: { ok: false, reason: 'too_long' } },
            scored('customer-2', 0.5),
          ],
        },
      }),
    );

    expect(container.textContent).toContain('Analyzed 3 of 3 messages.');
    expect(container.textContent).toContain('1 message could not be scored.');
    expect(container.textContent).toContain('Latest customer sentiment');
    // A score of 0.5 on the -1..1 scale is shown as 75 out of 100.
    expect(container.querySelector('.sentimentScore')?.textContent).toBe('75');
  });

  it('counts only messages that were analyzed', () => {
    const container = render(
      messages,
      analysis({ data: { messageSentiments: [scored('customer-1', 0.1)] } }),
    );

    expect(container.textContent).toContain('Analyzed 1 of 3 messages.');
    expect(container.textContent).not.toContain('could not be scored');
    // The latest customer message has no score yet, so no latest score is shown.
    expect(container.textContent).not.toContain('Latest customer sentiment');
  });

  it('invites the user to analyze when nothing is saved yet', () => {
    const container = render(messages, analysis());

    expect(container.textContent).toContain('No saved sentiment yet.');
    expect(analyzeButton(container).disabled).toBe(false);
  });

  it('cannot analyze an empty practice', () => {
    const container = render([], analysis());

    expect(container.textContent).toContain('Add messages before analyzing this practice.');
    expect(analyzeButton(container).disabled).toBe(true);
  });

  it.each([
    ['loading', { loading: true }, 'Loading saved sentiment…'],
    ['analyzing', { analyzing: true }, 'Analyzing practice sentiment…'],
  ])('shows progress and blocks analysis while %s', (_name, state, status) => {
    const container = render(messages, analysis(state));

    expect(container.querySelector('[role="status"]')?.textContent).toBe(status);
    expect(analyzeButton(container).disabled).toBe(true);
  });

  it('shows an analysis error', () => {
    const container = render(messages, analysis({ error: 'Sentiment is not available.' }));

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Sentiment is not available.',
    );
  });
});
