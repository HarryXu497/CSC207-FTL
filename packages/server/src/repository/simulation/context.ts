import type { Message } from 'src/entities';

/** How many of the latest messages go into the search query. */
const MAX_RECENT_MESSAGES = 4;
/** The longest call topic kept in the search query. */
const MAX_TOPIC_CHARACTERS = 300;
/** The longest part of each message kept in the search query. */
const MAX_MESSAGE_CHARACTERS = 500;

/**
 * Builds the text used to search company documents for the simulated customer.
 *
 * The query is the call topic followed by the last few messages, each labelled
 * with its speaker. Everything is trimmed to a fixed size so a long call cannot
 * produce a huge embedding request. Long messages keep their end, since the
 * latest words are the most relevant to the next reply. Empty messages are
 * skipped. This only shapes the search; the LLM still sees the full history.
 *
 * @param topic - The call's topic, such as "Damaged delivery"
 * @param history - The branch conversation so far, oldest first
 * @returns The search query, one line per part, or an empty string if there is
 * no topic or message text
 */
export function buildSimulationRetrievalQuery(
  topic: string,
  history: readonly Pick<Message, 'role' | 'content'>[],
): string {
  const topicText = topic.trim().slice(0, MAX_TOPIC_CHARACTERS);
  const recentMessages = history.slice(-MAX_RECENT_MESSAGES).flatMap(({ role, content }) => {
    const text = content.trim().slice(-MAX_MESSAGE_CHARACTERS);
    return text ? [`${role.toUpperCase()}: ${text}`] : [];
  });

  return [topicText ? `Topic: ${topicText}` : '', ...recentMessages].filter(Boolean).join('\n');
}
