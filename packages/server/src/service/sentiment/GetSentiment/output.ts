import type { MessageSentiment } from 'src/entities';

/** Presenter contract for saved results and errors, without depending on HTTP. */
export interface GetSentimentOutputBoundary {
  /** Presents the saved message sentiments, including an empty saved result. */
  present(output: GetSentimentOutputData): void;
  /** Reports that no sentiment analysis has been saved for the selected id. */
  presentNotFound(message: string): void;
  /** Reports that sentiment storage is not configured. */
  presentServiceUnavailable(): void;
}

/** The saved result passed from the interactor to the presenter. */
export interface GetSentimentOutputData {
  /** Each result stays associated with the id of the message it describes. */
  messageSentiments: MessageSentiment[];
}
