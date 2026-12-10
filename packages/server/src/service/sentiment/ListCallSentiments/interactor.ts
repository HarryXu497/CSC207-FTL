import type { Call } from 'src/entities';
import { NotFoundError } from 'src/errors';
import type {
  BranchRepository,
  CallRepository,
  MessageRepositoryBuilder,
  SentimentAnalyzer,
  SentimentRepository,
} from 'src/repository';
import { TARGET_LABELS } from '../target';
import type { ListCallSentimentsInputBoundary, ListCallSentimentsInputData } from './input';
import type { ListCallSentimentsOutputBoundary } from './output';

/**
 * Analyzes the stored transcript of a call or a branch and saves the result under its id. Calls and
 * branches share this use case; only the repository and message collection differ.
 *
 * Attributes:
 * -callsRepo: checks that a call exists before its transcript is analyzed
 * -branchRepo: checks that a branch exists before its transcript is analyzed
 * -messageRepoFactory: opens the message collection for the selected call or branch
 * -analyseMessages: analyzes message text without depending on a particular model
 * -sentimentRepo: stores the results under the selected call or branch id
 */
export class ListCallSentimentsInteractor implements ListCallSentimentsInputBoundary {
  constructor(
    private readonly callsRepo: CallRepository,
    private readonly branchRepo: BranchRepository,
    private readonly messageRepoFactory: MessageRepositoryBuilder,
    private readonly analyseMessages: SentimentAnalyzer,
    private readonly sentimentRepo: SentimentRepository,
  ) {}

  /**
   * Analyzes a stored transcript, saves its results, and passes them to the presenter.
   *
   * @param input - The id and target type of the transcript to analyze
   * @param presenter - Presents saved results or reports a missing call or branch
   * @throws If message loading, analysis, or saving fails.
   */
  async handle(
    { id, target }: ListCallSentimentsInputData,
    presenter: ListCallSentimentsOutputBoundary,
  ): Promise<void> {
    try {
      await this.getStored(id, target);
    } catch (e) {
      if (e instanceof NotFoundError) {
        presenter.presentNotFound(`${TARGET_LABELS[target]} with id ${id} not found.`);
        return;
      }

      throw e;
    }

    const collection = target === 'call' ? 'calls' : 'branches';
    const messages = await this.messageRepoFactory(collection, id).getAllMessages();

    const results = await this.analyseMessages.handle({
      messages: messages.map((message) => message.content),
    });

    // Analysis preserves input order. Keep each result, including a failure, with its message id.
    const messageSentiments = messages.flatMap((message, index) => {
      const result = results[index];
      return result ? [{ messageId: message.id, result }] : [];
    });

    // Only report success after saving succeeds, so the result can be read again later.
    await this.sentimentRepo.setSentiment(id, messageSentiments);

    presenter.present({ messageSentiments });
  }

  /**
   * Checks the selected repository for the transcript's owner.
   * @param id - The id of the call or branch
   * @param target - Selects the call repository or branch repository
   * @returns the stored call or branch
   */
  private getStored(id: string, target: ListCallSentimentsInputData['target']): Promise<Call> {
    return target === 'call' ? this.callsRepo.getCall(id) : this.branchRepo.getBranch(id);
  }
}
