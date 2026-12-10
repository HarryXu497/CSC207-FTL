import { NotFoundError, SimulationConflictError } from 'src/errors';
import type { BranchRepository, CallRepository, SimulationRepository } from 'src/repository';
import type { SimulateMessageInputBoundary, SimulateMessageInputData } from './input';
import type { SimulateMessageOutputBoundary } from './output';

/**
 * The interactor for the SimulateMessage use case: it continues a practice
 * branch by generating the customer's next message.
 *
 * It checks that the call and branch exist and belong together before asking
 * the simulation repository for a reply, so no LLM call is made for a bad
 * request. It depends only on repository interfaces, so it does not know
 * whether data comes from Firestore or memory, or which LLM is used.
 *
 * -callRepo: reads the original call
 * -branchRepo: reads the practice branch
 * -simulationRepo: generates the customer reply and saves it to the branch
 */
export class SimulateMessageInteractor implements SimulateMessageInputBoundary {
  constructor(
    private readonly callRepo: CallRepository,
    private readonly branchRepo: BranchRepository,
    private readonly simulationRepo: SimulationRepository,
  ) {}

  /**
   * Generates and saves the customer's reply, then presents the result.
   *
   * Known failures are sent to the presenter: a missing call or branch, or a
   * branch from another call, is "not found"; a conversation that changed
   * during generation is a "conflict".
   *
   * @param input - The call, branch and agent message the reply should answer
   * @param presenter - Receives the saved message or the failure
   * @throws Any unexpected error (for example, the LLM request failing), so the
   * server's error handler can answer with a generic 500
   */
  async handle(
    { callId, branchId, expectedLastMessageId }: SimulateMessageInputData,
    presenter: SimulateMessageOutputBoundary,
  ): Promise<void> {
    try {
      // Both lookups throw NotFoundError when the ID does not exist.
      await this.callRepo.getCall(callId);
      const branch = await this.branchRepo.getBranch(branchId);

      // A branch ID from a different call is treated as missing, so one call's
      // URL can never be used to continue another call's branch.
      if (branch.parentId !== callId) {
        presenter.presentNotFound(`Branch ${branchId} does not belong to call ${callId}.`);
        return;
      }

      const message = await this.simulationRepo.simulateCustomerReply(
        { callId, branchId },
        expectedLastMessageId,
      );

      presenter.present({ message });
    } catch (error) {
      if (error instanceof NotFoundError) {
        presenter.presentNotFound(error.message);
        return;
      }

      if (error instanceof SimulationConflictError) {
        presenter.presentConflict(error.message);
        return;
      }

      throw error;
    }
  }
}
