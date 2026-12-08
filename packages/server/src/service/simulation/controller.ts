import { Router, type Request } from 'express';
import z from 'zod';
import {
  SimulateMessagePresenter,
  type SimulateMessageInputBoundary,
  type SimulateMessageOutputBoundary,
} from './SimulateMessage';

/** The request body for POST /simulate: the agent message being answered. */
const simulateMessageSchema = z.object({
  expectedLastMessageId: z.string().trim().min(1),
});

/**
 * The controller for customer simulation.
 *
 * It turns an HTTP request into plain SimulateMessage input data and hands it
 * to the interactor. Validation of the URL and body happens here, so the
 * interactor only ever receives well-formed input.
 *
 * -interactor: the SimulateMessage use case, or null when simulation is turned
 * off (every request then answers 503)
 */
export class SimulationController {
  constructor(private readonly interactor: SimulateMessageInputBoundary | null) {}

  /**
   * Validates a simulate request and runs the SimulateMessage use case.
   *
   * @param req - Express request with `callId` and `branchId` path parameters
   * and an `expectedLastMessageId` in the JSON body
   * @param presenter - Receives the result or the validation error
   */
  async simulateMessage(req: Request, presenter: SimulateMessageOutputBoundary): Promise<void> {
    if (!this.interactor) {
      presenter.presentServiceUnavailable();
      return;
    }

    const { callId, branchId } = req.params;
    if (
      typeof callId !== 'string' ||
      !callId.trim() ||
      typeof branchId !== 'string' ||
      !branchId.trim()
    ) {
      presenter.presentBadRequest('callId and branchId are required.');
      return;
    }

    const parsed = simulateMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      presenter.presentBadRequest('expectedLastMessageId must be a non-empty string.');
      return;
    }

    await this.interactor.handle(
      { callId, branchId, expectedLastMessageId: parsed.data.expectedLastMessageId },
      presenter,
    );
  }

  /**
   * Builds the Express router for simulation.
   *
   * @returns A router with POST /calls/:callId/branches/:branchId/simulate
   */
  router(): Router {
    const router = Router();

    router.post('/calls/:callId/branches/:branchId/simulate', async (req, res) =>
      this.simulateMessage(req, new SimulateMessagePresenter(res)),
    );

    return router;
  }
}
