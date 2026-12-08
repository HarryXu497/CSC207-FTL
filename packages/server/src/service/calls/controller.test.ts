import { once } from 'node:events';
import type { Server } from 'node:http';
import type { Message } from 'src/entities';
import {
  createMessageRepositoryBuilder,
  InMemoryBranchRepository,
  InMemoryCallRepository,
} from 'src/repository';
import { createApp } from 'src/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CreateCallOutputData } from './CreateCall';
import type { GetCallOutputData } from './GetCall';

let server: Server;
let url: string;

beforeAll(async () => {
  const calls = new InMemoryCallRepository([]);
  const factory = createMessageRepositoryBuilder('memory');
  const branches = new InMemoryBranchRepository(calls, factory, []);
  server = createApp(calls, branches, factory, 'memory').listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server has no TCP address.');
  url = `http://127.0.0.1:${address.port}/api`;
});

afterAll(async () => {
  if (!server?.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
});

async function request(path: string, body?: unknown, method?: 'GET' | 'POST' | 'DELETE') {
  const init: RequestInit = { method: method ?? (body === undefined ? 'GET' : 'POST') };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${url}${path}`, init);
  return {
    status: response.status,
    body: response.status === 204 ? null : ((await response.json()) as unknown),
  };
}

describe('call controller', () => {
  it('creates a call with its initial messages and exposes it in call and message queries', async () => {
    const response = await request('/calls', {
      callData: { customerName: 'Priya', topic: 'Damaged delivery' },
      messageData: [
        {
          role: 'customer',
          content: 'My package arrived damaged.',
          createdAt: '2026-01-01T12:00:00.000Z',
        },
      ],
    });

    expect(response.status).toBe(201);
    const { callId } = response.body as CreateCallOutputData;

    const callResponse = await request(`/calls/${callId}`);
    expect(callResponse.status).toBe(200);
    expect((callResponse.body as GetCallOutputData).call).toMatchObject({
      id: callId,
      customerName: 'Priya',
      topic: 'Damaged delivery',
    });
    expect((callResponse.body as GetCallOutputData).call.createdAt).toEqual(expect.any(String));

    expect(await request('/calls')).toEqual({
      status: 200,
      body: { calls: [(callResponse.body as GetCallOutputData).call] },
    });

    const messagesResponse = await request(`/calls/${callId}/messages`);
    expect(messagesResponse.status).toBe(200);
    expect((messagesResponse.body as { messages: Message[] }).messages).toMatchObject([
      {
        role: 'customer',
        content: 'My package arrived damaged.',
        createdAt: '2026-01-01T12:00:00.000Z',
      },
    ]);
  });

  it('rejects invalid call data without creating a call', async () => {
    const before = await request('/calls');
    const invalidBodies = [
      { callData: { customerName: ' ', topic: 'Topic' }, messageData: [] },
      { callData: { customerName: 'Customer', topic: ' ' }, messageData: [] },
      {
        callData: { customerName: 'Customer', topic: 'Topic' },
        messageData: [{ role: 'unknown', content: 'Hello', createdAt: 'now' }],
      },
    ];

    for (const body of invalidBodies) {
      expect(await request('/calls', body)).toEqual({
        status: 400,
        body: { error: { message: 'That request was not valid.' } },
      });
    }

    expect(await request('/calls')).toEqual(before);
  });

  it('deletes an existing call and returns not found for a missing call', async () => {
    const created = await request('/calls', {
      callData: { customerName: 'Dana', topic: 'Account access' },
      messageData: [],
    });
    const { callId } = created.body as CreateCallOutputData;

    expect(await request(`/calls/${callId}`, undefined, 'DELETE')).toEqual({
      status: 204,
      body: null,
    });
    expect(await request(`/calls/${callId}`)).toMatchObject({
      status: 404,
      body: { error: { message: expect.any(String) } },
    });
    expect(await request('/calls/unknown', undefined, 'DELETE')).toMatchObject({
      status: 404,
      body: { error: { message: expect.any(String) } },
    });
  });
});
