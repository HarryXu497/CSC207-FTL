/**
 * THis file contains contracts for generating customer replies from a saved debrief and branch history.
 */

import type { CustomerDebrief, Message } from 'src/entities';

/**
 * An interface representing the information available when generating a reply.
 *
 * Attributes:
 * -debrief: the customer's saved starting problem, goal, knowledge, and unknowns
 * -history: the current branch conversation, including messages after the branch point
 */
export interface SimulationGenerationInput {
  debrief: CustomerDebrief;
  history: readonly Pick<Message, 'role' | 'content'>[];
}

/**
 * The contract for the customer reply generator.
 */
export interface SimulationGenerator {
  /**
   * Generates the next customer reply without saving it.
   *
   * @param input - The saved customer debrief and current branch history
   * @returns the next customer message as text
   */
  generate(input: SimulationGenerationInput): Promise<string>;
}
