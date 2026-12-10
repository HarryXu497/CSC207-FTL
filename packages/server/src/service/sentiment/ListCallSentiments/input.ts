import type { SentimentTarget } from '../target';
import type { ListCallSentimentsOutputBoundary } from './output';

/** Contract for analyzing and saving the sentiment of a stored transcript. */
export interface ListCallSentimentsInputBoundary {
  /** Analyzes the selected transcript and passes the outcome to the presenter. */
  handle(
    input: ListCallSentimentsInputData,
    presenter: ListCallSentimentsOutputBoundary,
  ): Promise<void>;
}

/** Identifies the stored transcript to analyze. */
export interface ListCallSentimentsInputData {
  /** The id of the call or branch whose stored transcript is analyzed. */
  id: string;
  /** Selects whether messages are loaded from a call or a branch. */
  target: SentimentTarget;
}
