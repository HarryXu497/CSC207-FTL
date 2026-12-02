import type { Accuracy, AccuracyVerdict, Message } from '@recall/server/entities';

const verdictPriority: Record<AccuracyVerdict, number> = {
  supported: 0,
  not_verifiable: 1,
  unsupported: 2,
  contradicted: 2,
};

export function accuracyVerdictsByMessageId(
  messages: Message[],
  accuracy: Pick<Accuracy, 'claims' | 'messageIds'> | null | undefined,
): Map<string, AccuracyVerdict> {
  const verdicts = new Map<string, AccuracyVerdict>();
  const analyzedMessageIds = accuracy?.messageIds;
  if (
    !analyzedMessageIds ||
    analyzedMessageIds.length !== messages.length ||
    !analyzedMessageIds.every((id, index) => id === messages[index]?.id)
  ) {
    return verdicts;
  }

  for (const claim of accuracy.claims) {
    const messageId = claim.messageId ?? analyzedMessageIds[claim.messageIndex];
    if (!messageId) continue;

    const current = verdicts.get(messageId);
    if (!current || verdictPriority[claim.verdict] > verdictPriority[current]) {
      verdicts.set(messageId, claim.verdict);
    }
  }
  return verdicts;
}
