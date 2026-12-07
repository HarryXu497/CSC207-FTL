import { ChatOpenAI } from '@langchain/openai';
import type {BranchRepository, MessageRepositoryBuilder,} from '../repository/database';
import { RagCustomerDebriefGenerator } from '../repository/simulation/CustomerDebriefGenerator';
import { ChatModelLlmClient } from '../repository/llm';
import {
  RagSimulationGenerator,
  StoredSimulationRepository,
  type SimulationRepository,
} from '../repository/simulation';
import { buildRagRetriever } from './rag';


/**
 * Builds the simulation repository and the generators it depends on.
 *
 * The debrief generator receives a retriever and an LLM client. The reply
 * generator receives only the LLM client b/c its context comes from
 * the saved debrief and branch history.
 *
 * @param branchRepo - repository used to read branches and persist their debriefs
 * @param messageRepoFactory - Provides access to the stored branch conversations
 * @param env - environment Settings for simulation, model selection, and retrieval
 * @returns The configured simulation repository, or null when simulation is unavailable
 * @throws If simulation is explicitly enabled without an OpenAI API key.
 */
export function buildSimulationRepository(
  branchRepo: BranchRepository,
  messageRepoFactory: MessageRepositoryBuilder,
  env: NodeJS.ProcessEnv = process.env,
): SimulationRepository | null {
  const enabled = env.SIMULATION_ENABLED?.trim();
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (enabled && enabled !== 'true') return null;
  if (!apiKey) {
    if (enabled === 'true') {
      throw new Error('OPENAI_API_KEY is required when SIMULATION_ENABLED=true.');
    }
    return null;
  }

  const model = env.SIMULATION_MODEL?.trim() || 'gpt-4o-mini';

  const llm = new ChatModelLlmClient(
    new ChatOpenAI({ apiKey, model, timeout: 30_000, maxRetries: 1 }),
  );

    return new StoredSimulationRepository(
    branchRepo,
    messageRepoFactory,
    new RagSimulationGenerator(llm),
    new RagCustomerDebriefGenerator(buildRagRetriever(apiKey, env), llm),
  );
}
