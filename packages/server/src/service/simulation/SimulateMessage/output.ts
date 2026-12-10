import type { Message } from 'src/entities';

/**
 * The output boundary for the SimulateMessage use case.
 *
 * The interactor calls exactly one of these methods per request. Each method
 * describes an outcome, not an HTTP status, so the same use case could be
 * presented by something other than Express.
 */
export interface SimulateMessageOutputBoundary {
  /** The customer reply was generated and saved. */
  present(output: SimulateMessageOutputData): void;
  /** The request was missing a call ID, branch ID or expected message ID. */
  presentBadRequest(message: string): void;
  /** The call or branch does not exist, or the branch belongs to another call. */
  presentNotFound(message: string): void;
  /**
   * The branch changed while the reply was being generated (for example, the
   * agent sent another message), so the reply was not saved.
   */
  presentConflict(message: string): void;
  /** Simulation is turned off, usually because no OpenAI API key is set. */
  presentServiceUnavailable(): void;
}

/** The data returned when a simulated customer message is saved. */
export interface SimulateMessageOutputData {
  /** The customer message after it has been saved to the branch. */
  message: Message;
}
