import { InvalidBranchPointError } from 'src/errors';
import type { Call } from './calls';

/**
 * This is an interface representing the fake customer's starting context during a simulation.
 *
 * This is generated once using the conversation before the branch point, and
 * relevant company excerpts. It is saved on the branch so later replies use the same
 * starting facts instead of generating a different debrief each time. This basically ensures that RAG is
 * used to ground customers into realistic and on topic requests for the agent, but since RAG has access to 
 * all compnay information, it doesnt make sense to provide all that info to a fake customer if we want to keep
 * simulation realistic. Thus we make this debreif to cherry pick what the customer needs to stay grounded. And give this 
 * to the fake customer instead of the rag ouput
 *
 * The debrief stays unchanged as the conversation continues. New information is
 * provided to the reply model through the current branch history.
 *
 * Attributes:
 * -version: identifies the structure of the saved debrief, currently 1
 * -problem: the customer's established problem, or null if it has not been stated
 * -goal: the outcome the customer wants, or null if it has not been stated
 * -knownFacts: information established as customer knowledge, including their reported experiences
 * -unknowns: relevant information that the customer does not know or lacks. For example, if the real customer does not know order number, the fake one should maintain that and not make it up
 * -unverifiedClaims: statements made by the agent that the customer may want to refer to. (i.e "The agent said a replacement would be free")
 */
export interface CustomerDebrief {
  version: 1;
  problem: string | null;
  goal: string | null;
  knownFacts: string[];
  unknowns: string[];
  unverifiedClaims: string[];
}

export interface Branch extends Call {
  parentId: string;
  /** Index of the original message to replace; only earlier messages are copied. */
  branchIndex: number;
  customerDebrief?: CustomerDebrief;
}

/** Number of messages to copy when branching at an existing original message. */
export function getBranchPrefixLength(branchIndex: number, messageCount: number): number {
  if (!Number.isInteger(branchIndex) || branchIndex < 0 || branchIndex >= messageCount) {
    throw new InvalidBranchPointError(
      `Branch index out of range: got ${branchIndex}, call has ${messageCount} messages`,
    );
  }
  return branchIndex;
}
