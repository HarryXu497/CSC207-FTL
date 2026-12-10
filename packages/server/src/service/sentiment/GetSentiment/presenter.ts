import type { Response } from 'express';
import type { WithError } from 'src/entities';
import type { GetSentimentOutputBoundary, GetSentimentOutputData } from './output';

/** Converts saved-result outcomes into HTTP responses, keeping Express out of the interactor. */
export class GetSentimentPresenter implements GetSentimentOutputBoundary {
  /** @param res - The Express response used to return the result or error */
  constructor(private readonly res: Response<WithError<GetSentimentOutputData>>) {}

  /** Sends the saved sentiments as JSON. */
  present(output: GetSentimentOutputData): void {
    this.res.json(output);
  }

  /** Sends HTTP 404 when no analysis has been saved. */
  presentNotFound(message: string): void {
    this.res.status(404).json({ error: { message } });
  }

  /** Sends HTTP 503 when sentiment storage is unavailable in the server configuration. */
  presentServiceUnavailable(): void {
    this.res.status(503).json({
      error: {
        message: 'Saving sentiment results is not configured on this server.',
      },
    });
  }
}
