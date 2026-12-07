/**
 * Test File for the simulation configuration in config/simulation.ts
 *
 * Checks when simulation is available and that constructing the repository
 * does not make external requests.
 *
 * USE: npx vitest run packages/server/src/config/simulation.test.ts
 */

import {
  createMessageRepositoryBuilder,
  InMemoryCallRepository,
  InMemoryBranchRepository,
} from '../repository/database';
import { StoredSimulationRepository } from '../repository/simulation';
import { describe, expect, it, vi } from 'vitest';
import { buildSimulationRepository } from './simulation';

const calls = new InMemoryCallRepository([]);
const factory = createMessageRepositoryBuilder('memory');
const branches = new InMemoryBranchRepository(calls, factory, []);
const enabled: NodeJS.ProcessEnv = {
  SIMULATION_ENABLED: 'true',
  OPENAI_API_KEY: 'test-key',
  SIMULATION_MODEL: 'test-chat-model',
};

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('buildSimulationRepository', () => {
  it('leaves simulation unavailable by default without requiring credentials', () => {
    expect(buildSimulationRepository(branches, factory, {})).toBeNull();
  });

  it('uses the server key and default model without a simulation flag', () => {
    expect(
      buildSimulationRepository(branches, factory, { OPENAI_API_KEY: 'test-key' }),
    ).toBeInstanceOf(StoredSimulationRepository);
  });

  it('preserves an explicit opt-out', () => {
    expect(
      buildSimulationRepository(branches, factory, { ...enabled, SIMULATION_ENABLED: 'false' }),
    ).toBeNull();
  });

  it('requires a server key if explicitly enabled', () => {
    expect(() =>
      buildSimulationRepository(branches, factory, { SIMULATION_ENABLED: 'true' }),
    ).toThrow('OPENAI_API_KEY is required');
  });

  it('constructs the configured service without calling external APIs at startup', () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Unexpected external request.'));

    try {
      const repository = buildSimulationRepository(branches, factory, {
        ...enabled,
        CHROMA_URL: 'https://chroma.example.com:8443',
        CHROMA_COLLECTION: 'company-documents',
        RAG_EMBEDDING_MODEL: 'text-embedding-3-small',
      });

      expect(repository).toBeInstanceOf(StoredSimulationRepository);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});
