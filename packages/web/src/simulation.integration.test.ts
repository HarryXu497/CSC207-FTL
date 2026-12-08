import { once } from 'node:events';
import {
  EMOTION_LABELS,
  type Call,
  type CustomerDebrief,
  type Document,
  type Message,
} from '@recall/server/entities';
import {
  AnalyseMessages,
  createMessageRepositoryBuilder,
  InMemoryAccuracyRepository,
  InMemoryBranchRepository,
  InMemoryCallRepository,
  InMemorySentimentRepository,
  RagSimulationGenerator,
  StoredSimulationRepository,
  type AccuracyAnalyzer,
  type LlmClient,
  type Retriever,
} from '@recall/server/repository';
import { RagCustomerDebriefGenerator } from '@recall/server/repository/simulation/CustomerDebriefGenerator';
import { createApp } from '@recall/server/server';
import { describe, expect, it, vi } from 'vitest';
import { api } from './api';

//FOR THE BELOW: refer to the test titles for documentation for each test
describe('simulation through the web API client', () => {
  it('branches, retries debrief generation, saves a customer reply, and reopens the conversation', async () => {
    const call: Call = {
      id: 'call-1',
      customerName: 'Priya',
      topic: 'Damaged delivery',
      createdAt: '2026-01-01T12:00:00.000Z',
    };
    const factory = createMessageRepositoryBuilder('memory');
    const calls = new InMemoryCallRepository([call]);
    const branches = new InMemoryBranchRepository(calls, factory, []);
    const history: Omit<Message, 'id'>[] = [
      { role: 'customer', content: 'My lamp arrived damaged.', createdAt: call.createdAt },
      {
        role: 'agent',
        content: 'Original reply to replace.',
        createdAt: '2026-01-01T12:01:00.000Z',
      },
      {
        role: 'customer',
        content: 'Later original response.',
        createdAt: '2026-01-01T12:02:00.000Z',
      },
    ];
    await factory('calls', call.id).addMessages(history);
    const original = await factory('calls', call.id).getAllMessages();

    const document: Document = {
      id: 'replacement-policy',
      content: 'Damaged deliveries can be replaced within 14 days.',
      metadata: { source: 'replacement-policy.txt' },
    };
    const debrief: CustomerDebrief = {
      version: 1,
      problem: 'The customer reports that their lamp arrived damaged.',
      goal: null,
      knownFacts: ['The customer reports that their lamp arrived damaged.'],
      unknowns: ['Order number', 'Requested resolution'],
      unverifiedClaims: [],
    };

    const retriever: Retriever = { search: vi.fn().mockResolvedValue([document]) };
    const complete = vi
      .fn<LlmClient['complete']>()
      .mockRejectedValueOnce(new Error('Provider temporarily unavailable'))
      .mockResolvedValueOnce(JSON.stringify(debrief))
      .mockResolvedValueOnce('I do not have my order number handy.');

    const simulationRepo = new StoredSimulationRepository(
      branches,
      factory,
      new RagSimulationGenerator({ complete }),
      new RagCustomerDebriefGenerator(retriever, { complete }),
    );

    const analyze = vi.fn<AccuracyAnalyzer['analyze']>().mockResolvedValue({
      claims: [],
      documents: { required: [], recommended: [] },
      claimsTruncated: false,
      promptVersion: 'test',
    });
    const server = createApp(calls, branches, factory, 'memory', {
      simulationRepo,
      accuracyAnalyzer: { analyze },
      accuracyRepo: new InMemoryAccuracyRepository(),
      analyseMessages: new AnalyseMessages(
        {
          classify: async () =>
            EMOTION_LABELS.map((label) => ({ label, score: Number(label === 'neutral') })),
        },
        { estimate: async () => ({ valence: 0, arousal: 0.5, dominance: 0.5 }) },
      ),
      sentimentRepo: new InMemorySentimentRepository(),
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
      const address = server.address();
      if (!address || typeof address === 'string')
        throw new Error('Test server has no TCP address.');
      const origin = `http://127.0.0.1:${address.port}`;
      const realFetch = globalThis.fetch;
      vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
        if (typeof input !== 'string' || !input.startsWith('/api/')) {
          throw new Error('Expected a local API request.');
        }
        return realFetch(`${origin}${input}`, init);
      });

      expect(await api.getCall(call.id)).toEqual({ call });
      await expect(api.getCall('missing-call')).rejects.toMatchObject({
        status: 404,
        message: 'Call not found: missing-call',
      });

      const { branch } = await api.createBranch(call.id, { branchIndex: 1 });
      expect((await api.listBranches(call.id)).branches).toEqual([branch]);
      expect((await api.getBranch(call.id, branch.id)).branch).toEqual(branch);
      const { messages: prefix } = await api.getBranchMessages(call.id, branch.id);
      expect(prefix.map((message) => message.content)).toEqual(['My lamp arrived damaged.']);

      const { message: agent } = await api.postBranchMessage(call.id, branch.id, {
        role: 'agent',
        content: 'I can arrange a replacement. What is your order number?',
      });

      const logging = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await expect(
          api.simulateMessage(call.id, branch.id, { expectedLastMessageId: agent.id }),
        ).rejects.toMatchObject({ status: 500 });
      } finally {
        logging.mockRestore();
      }

      expect(await api.getBranchMessages(call.id, branch.id)).toEqual({
        messages: [...prefix, agent],
      });
      expect((await branches.getBranch(branch.id)).customerDebrief).toBeUndefined();

      const { message: customer } = await api.simulateMessage(call.id, branch.id, {
        expectedLastMessageId: agent.id,
      });
      expect(customer).toMatchObject({
        role: 'customer',
        content: 'I do not have my order number handy.',
      });

      const conversation = { messages: [...prefix, agent, customer] };
      expect(await api.getBranchMessages(call.id, branch.id)).toEqual(conversation);
      expect((await api.getBranch(call.id, branch.id)).branch.customerDebrief).toEqual(debrief);

      const accuracy = await api.analyzeBranchAccuracy(call.id, branch.id);
      expect(analyze).toHaveBeenCalledWith(
        conversation.messages.map(({ role, content }) => ({ role, content })),
        call.topic,
      );
      expect(await api.getBranchAccuracy(call.id, branch.id)).toEqual(accuracy);

      const sentiment = await api.analyzeBranchSentiment(call.id, branch.id);
      expect(sentiment.messageSentiments.map(({ messageId }) => messageId)).toEqual(
        conversation.messages.map(({ id }) => id),
      );
      expect(await api.getBranchSentiment(call.id, branch.id)).toEqual(sentiment);
      expect(await api.getCallMessages(call.id)).toEqual({ messages: original });

      expect(retriever.search).toHaveBeenCalledTimes(2);
      for (const [query, limit] of vi.mocked(retriever.search).mock.calls) {
        expect(query).toContain('My lamp arrived damaged.');
        expect(query).not.toContain(agent.content);
        expect(query).not.toContain('Later original response.');
        expect(limit).toBe(5);
      }

      expect(complete).toHaveBeenCalledTimes(3);
      const debriefRequest = JSON.parse(complete.mock.calls[1]![0].user);
      expect(debriefRequest).toEqual({
        scenario: { customerName: call.customerName, topic: call.topic },
        history: [{ role: 'customer', content: 'My lamp arrived damaged.' }],
        companyDocuments: [{ id: document.id, content: document.content }],
      });

      const replyRequest = JSON.parse(complete.mock.calls[2]![0].user);
      expect(replyRequest).toEqual({
        scenario: { customerName: call.customerName, topic: call.topic },
        debrief,
        history: [
          { role: 'customer', content: 'My lamp arrived damaged.' },
          { role: 'agent', content: agent.content },
        ],
      });
      expect(complete.mock.calls[2]![0].user).not.toContain(document.content);

      await expect(
        api.simulateMessage(call.id, branch.id, { expectedLastMessageId: agent.id }),
      ).rejects.toMatchObject({ status: 409 });
      expect(complete).toHaveBeenCalledTimes(3);
      expect(await api.getBranchMessages(call.id, branch.id)).toEqual(conversation);
    } finally {
      vi.unstubAllGlobals();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    }
  });
});
