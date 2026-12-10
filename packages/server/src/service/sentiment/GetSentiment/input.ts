import type { SentimentTarget } from '../target';
import type { GetSentimentOutputBoundary } from './output';

/** Contract for reading previously saved sentiment results. */
export interface GetSentimentInputBoundary {
  /** Reads the result for the selected id and passes the outcome to the presenter. */
  handle(input: GetSentimentInputData, presenter: GetSentimentOutputBoundary): Promise<void>;
}

/** Identifies wHose saved sentiment result should be read. */
export interface GetSentimentInputData {
  /** The id of the call or branch whose saved result is read. */
  id: string;
  /** Identifies whether the id belongs to a call or branch. */
  target: SentimentTarget;
}
