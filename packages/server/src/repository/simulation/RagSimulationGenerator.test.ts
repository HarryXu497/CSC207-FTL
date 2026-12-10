/**
 * Test File for the class in RagSimulationGenerator.ts
 *
 * Checks the context sent to the reply model and handling of empty replies.
 * Uses a fake LLM client, so no real replies are generated.
 *
 * USE: npx vitest run RagSimulationGenerator.test.ts
 */

import type { CustomerDebrief } from 'src/entities';
import { LlmOutputError } from 'src/errors';
import { describe, expect, it, vi } from 'vitest';
import type { LlmClient } from '../llm';
import { RagSimulationGenerator } from './RagSimulationGenerator';

const scenario = { customerName: 'Priya', topic: 'Damaged delivery' };

const debrief: CustomerDebrief = {
  version: 1,
  problem: 'The delivery arrived damaged.',
  goal: null,
  knownFacts: ['The customer reports a damaged delivery.'],
  unknowns: ['Order number', 'Requested resolution'],
  unverifiedClaims: [],
};

const history = [{ role: 'agent', content: 'What is your order number?' }] as const;

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('RagSimulationGenerator', () => {
  it('passes the scenario, saved debrief, and history to the reply model', async () => {
    const complete = vi.fn<LlmClient['complete']>().mockResolvedValue('  I do not have it here. ');

    const generator = new RagSimulationGenerator({ complete });

    await expect(generator.generate({ scenario, debrief, history })).resolves.toBe(
      'I do not have it here.',
    );

    expect(complete).toHaveBeenCalledTimes(1);

    expect(JSON.parse(complete.mock.calls[0]![0].user)).toEqual({
      scenario,
      debrief,
      history,
    });
  });

  it('rejects blank replies', async () => {
    const generator = new RagSimulationGenerator({
      complete: async () => ' \n\t',
    });

    await expect(generator.generate({ scenario, debrief, history })).rejects.toBeInstanceOf(
      LlmOutputError,
    );
  });
});
