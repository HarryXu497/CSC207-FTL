/**
 * Implementation of the customer reply generator using the application's LLM client.
 *
 * Builds a prompt from the saved customer debrief and current branch history.
 * Document retrieval and debrief persistence happen outside this file.
 */

import { LlmOutputError } from 'src/errors';
import type { LlmClient } from '../llm';
import { buildSimulationPrompt } from './prompts';
import type {
  SimulationGenerationInput,
  SimulationGenerator,
} from './SimulationGenerator';

/**
 * A class that generates the next customer message from the saved simulation context.
 *
 * Attributes:
 * -llm: the client used to send the prompt and receive the generated reply
 */
export class RagSimulationGenerator implements SimulationGenerator {
  constructor(private readonly llm: LlmClient) {}

  /**
   * Generates a customer reply and removes surrounding whitespace.
   *
   * The reply is returned to the stored simulation repository, which checks
   * whether the conversation has changed before saving it.
   *
   * @param input - th saved customer debrief and current branch history
   * @returns a nonempty customer reply
   * @throws LlmOutputError if the model returns an empty or whitespace-only reply.
   */
  async generate(input: SimulationGenerationInput): Promise<string> {
    const reply = (
      await this.llm.complete(buildSimulationPrompt(input))
    ).trim();

    if (!reply) {
      throw new LlmOutputError('The model returned an empty customer reply.');
    }

    return reply;
  }
}