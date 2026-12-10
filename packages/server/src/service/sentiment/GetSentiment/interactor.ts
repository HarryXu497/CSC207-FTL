import type { SentimentRepository } from 'src/repository';
import { TARGET_LABELS } from '../target';
import type { GetSentimentInputBoundary, GetSentimentInputData } from './input';
import type { GetSentimentOutputBoundary } from './output';

/**
 * Reads saved sentiment results without running the sentiment models again.
 * Calls and branches use their own ids to keep their results separate.
 *
 * Attributes:
 * -repo: the repository containing previously saved message sentiments
 */
export class GetSentimentInteractor implements GetSentimentInputBoundary {
  constructor(private readonly repo: SentimentRepository) {}

  /**
   * Reads the saved result and reports whether analysis has been stored yet.
   *
   * @param input - The id and target type whose saved result should be read
   * @param presenter - Presents the result or reports that no analysis is saved
   * @throws If reading the sentiment repository fails.
   */
  async handle(
    { id, target }: GetSentimentInputData,
    presenter: GetSentimentOutputBoundary,
  ): Promise<void> {
    const messageSentiments = await this.repo.getSentimentForCall(id);

    // An empty array is a saved result for an empty transcript. Only null means no analysis exists.
    if (messageSentiments === null) {
      presenter.presentNotFound(
        `${TARGET_LABELS[target]} ${id} has not been analyzed for sentiment yet.`,
      );
      return;
    }

    presenter.present({ messageSentiments });
  }
}
