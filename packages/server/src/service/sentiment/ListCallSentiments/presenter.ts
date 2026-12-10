import type { Response } from 'express';
import type { WithError } from 'src/entities';
import type { ListCallSentimentsOutputBoundary, ListCallSentimentsOutputData } from './output';

/** Converts analysis outcomes into HTTP responses */
export class ListCallSentimentsPresenter implements ListCallSentimentsOutputBoundary {
  /** @param res - The Express response used to return the result or error */
  constructor(private readonly res: Response<WithError<ListCallSentimentsOutputData>>) {}

  /** Sends the analyzed and saved sentiments as JSON. */
  present(output: ListCallSentimentsOutputData): void {
    this.res.json(output);
  }

  /** Sends HTTP 404 when the selected call or branch does not exist. */
  presentNotFound(message: string): void {
    this.res.status(404).json({
      error: {
        message,
      },
    });
  }

  /** Sends HTTP 400 when request parameters are invalid. */
  presentBadRequest(message: string): void {
    this.res.status(400).json({
      error: {
        message,
      },
    });
  }

  /** Sends HTTP 503 when analysis or result storage is not configured. */
  presentServiceUnavailable(): void {
    this.res.status(503).json({
      error: {
        message: 'Sentiment analysis is not available.',
      },
    });
  }
}
