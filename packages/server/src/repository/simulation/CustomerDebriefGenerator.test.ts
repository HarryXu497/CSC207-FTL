/**
 * Test File for the generator and validation in CustomerDebriefGenerator.ts
 *
 * Uses fake retrieval and LLM responses, so no external services are called.
 *
 * USE: npx vitest run CustomerDebriefGenerator.test.ts
 */

import type { CustomerDebrief } from 'src/entities';
import { LlmOutputError } from 'src/errors';
import { describe, expect, it, vi } from 'vitest';
import type { LlmClient } from '../llm';
import type { Retriever } from '../rag/retriever';
import { RagCustomerDebriefGenerator } from './CustomerDebriefGenerator';

const debrief: CustomerDebrief = {
  version: 1,
  problem: 'The delivery arrived damaged.',
  goal: null,
  knownFacts: ['The customer reports a damaged delivery.'],
  unknowns: ['Order number', 'Requested resolution'],
  unverifiedClaims: [],
};

const input = {
  scenario: { customerName: 'Priya', topic: 'Damaged delivery' },
  history: [
    { role: 'customer', content: 'The delivery arrived damaged.' },
  ] as const,
};

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('RagCustomerDebriefGenerator', () => {
  it('retrieves at most five excerpts and validates the debrief', async () => {
    const documents = Array.from({ length: 6 }, (_, i) => ({
      id: String(i),
      content: 'Internal replacement procedure.',
    }));

    const search = vi.fn<Retriever['search']>().mockResolvedValue(documents);
    const complete = vi
      .fn<LlmClient['complete']>()
      .mockResolvedValue(JSON.stringify(debrief));

    const generator = new RagCustomerDebriefGenerator(
      { search },
      { complete },
    );

    await expect(generator.generate(input)).resolves.toEqual(debrief);

    expect(search).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(input.history[0].content),
      5,
    );

    expect(JSON.parse(complete.mock.calls[0]![0].user)).toEqual({
      ...input,
      companyDocuments: documents.slice(0, 5),
    });
  });

  it.each([
    'not JSON',
    '{}',
    JSON.stringify({ ...debrief, knownFacts: [42] }),
  ])('rejects invalid output: %s', async (output) => {
    const generator = new RagCustomerDebriefGenerator(
      { search: async () => [] },
      { complete: async () => output },
    );

    await expect(generator.generate(input)).rejects.toBeInstanceOf(
      LlmOutputError,
    );
  });

  it('can initialize from the transcript if retrieval fails', async () => {
    const complete = vi
      .fn<LlmClient['complete']>()
      .mockResolvedValue(JSON.stringify(debrief));

    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const generator = new RagCustomerDebriefGenerator(
        {
          search: async () => {
            throw new Error('Unavailable');
          },
        },
        { complete },
      );

      await expect(generator.generate(input)).resolves.toEqual(debrief);

      expect(
        JSON.parse(complete.mock.calls[0]![0].user).companyDocuments,
      ).toEqual([]);
    } finally {
      warning.mockRestore();
    }
  });
});