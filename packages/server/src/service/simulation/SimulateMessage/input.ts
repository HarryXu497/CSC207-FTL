import type { SimulateMessageOutputBoundary } from './output';

/**
 * The input boundary for the SimulateMessage use case.
 *
 * A controller calls this to ask for the next simulated customer message in a
 * practice branch. The result is sent to the given presenter rather than
 * returned, so the use case never depends on how the response is delivered.
 */
export interface SimulateMessageInputBoundary {
  /**
   * Generates and saves the customer's reply to the latest agent message in a branch.
   *
   * @param input - Identifies the call, the branch and the agent message being answered
   * @param presenter - Receives either the saved customer message or the reason it failed
   */
  handle(input: SimulateMessageInputData, presenter: SimulateMessageOutputBoundary): Promise<void>;
}

/** The plain data a controller passes in to simulate one customer message. */
export interface SimulateMessageInputData {
  /** The original call the practice branch was created from. */
  callId: string;
  /** The practice branch to continue. */
  branchId: string;
  /** The saved agent message that the customer reply should answer. */
  expectedLastMessageId: string;
}
