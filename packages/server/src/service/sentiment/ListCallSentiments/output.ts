import type { MessageSentiment } from 'src/entities';

export interface ListCallSentimentsOutputBoundary {
  /** Presents the analyzed results after they have been saved. */
  present(output: ListCallSentimentsOutputData): void;
  /** Reports that the selected call or branch does not exist. */
  presentNotFound(message: string): void;
  /** Reports invalid request parameters. */
  presentBadRequest(message: string): void;
  /** Reports that the analyzer or sentiment storage is not configured. */
  presentServiceUnavailable(): void;
}

/** The analyzed results passed from the interactor to the presenter. */
export interface ListCallSentimentsOutputData {
  /** Includes successful scores and message-level failures, each matched to its message id. */
  messageSentiments: MessageSentiment[];
}
