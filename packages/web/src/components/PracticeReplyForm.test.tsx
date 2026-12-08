// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Message } from '@recall/server/entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '../api';
import PracticeReplyForm from './PracticeReplyForm';

// Keep the real ApiError so the form can read error statuses; only the requests are faked.
vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    api: {
      postBranchMessage: vi.fn(),
      simulateMessage: vi.fn(),
      getBranchMessages: vi.fn(),
    },
  };
});

const postBranchMessage = vi.mocked(api.postBranchMessage);
const simulateMessage = vi.mocked(api.simulateMessage);
const getBranchMessages = vi.mocked(api.getBranchMessages);

function message(id: string, role: Message['role'], content = id): Message {
  return { id, role, content, createdAt: '2026-01-01T12:00:00.000Z' };
}

const customerOpening = message('customer-1', 'customer', 'My lamp arrived broken.');
const agentReply = message('agent-1', 'agent', 'I can send a replacement today.');
const customerReply = message('customer-2', 'customer', 'Thank you, that works.');

/**
 * Renders the form the way the branch page does: the page keeps the message
 * list in state, and the form's callbacks update it.
 */
function Harness({ initial }: { initial: Message[] }) {
  const [messages, setMessages] = useState(initial);
  return (
    <>
      <ol>
        {messages.map((item) => (
          <li key={item.id} data-role={item.role}>
            {item.content}
          </li>
        ))}
      </ol>
      <PracticeReplyForm
        callId="call-1"
        branchId="branch-1"
        lastMessage={messages.at(-1)}
        onSaved={(saved) => setMessages((current) => [...current, saved])}
        onRefreshed={setMessages}
      />
    </>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function render(initial: Message[]) {
  await act(async () => root.render(<Harness initial={initial} />));
}

/** Types into the reply box the way a user would, so React sees the change. */
async function typeReply(text: string) {
  const textarea = container.querySelector('textarea')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    setValue.call(textarea, text);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function button(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (item) => item.textContent === label,
  );
  if (!found) throw new Error(`No "${label}" button.`);
  return found;
}

async function click(label: string) {
  await act(async () => button(label).click());
}

function shownMessages() {
  return [...container.querySelectorAll('li')].map((item) => item.textContent);
}

describe('PracticeReplyForm', () => {
  it('saves the agent reply, then shows the simulated customer reply', async () => {
    postBranchMessage.mockResolvedValue({ message: agentReply });
    simulateMessage.mockResolvedValue({ message: customerReply });
    await render([customerOpening]);

    await typeReply(`  ${agentReply.content}  `);
    await click('Send reply');

    expect(postBranchMessage).toHaveBeenCalledExactlyOnceWith('call-1', 'branch-1', {
      role: 'agent',
      content: agentReply.content,
    });
    expect(simulateMessage).toHaveBeenCalledExactlyOnceWith('call-1', 'branch-1', {
      expectedLastMessageId: agentReply.id,
    });
    expect(shownMessages()).toEqual([
      customerOpening.content,
      agentReply.content,
      customerReply.content,
    ]);
    expect(container.querySelector('textarea')!.value).toBe('');
  });

  it('does not send a blank reply', async () => {
    await render([customerOpening]);

    await typeReply('   ');

    expect(button('Send reply').disabled).toBe(true);
    expect(postBranchMessage).not.toHaveBeenCalled();
  });

  it('keeps the saved reply and offers a retry when simulation is unavailable', async () => {
    postBranchMessage.mockResolvedValue({ message: agentReply });
    simulateMessage.mockRejectedValueOnce(new ApiError(503, 'Simulation is not available.'));
    getBranchMessages.mockResolvedValue({ messages: [customerOpening, agentReply] });
    await render([customerOpening]);

    await typeReply(agentReply.content);
    await click('Send reply');

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Customer replies are unavailable right now. Your reply is saved.',
    );
    expect(shownMessages()).toEqual([customerOpening.content, agentReply.content]);
    expect(container.querySelector('textarea')!.disabled).toBe(true);

    // Retrying asks for the customer reply again without re-sending the agent reply.
    simulateMessage.mockResolvedValueOnce({ message: customerReply });
    await click('Retry customer reply');

    expect(postBranchMessage).toHaveBeenCalledOnce();
    expect(simulateMessage).toHaveBeenCalledTimes(2);
    expect(shownMessages()).toEqual([
      customerOpening.content,
      agentReply.content,
      customerReply.content,
    ]);
  });

  it('loads the latest conversation when it changed during generation', async () => {
    const otherReply = message('customer-3', 'customer', 'Never mind, I found it.');
    postBranchMessage.mockResolvedValue({ message: agentReply });
    simulateMessage.mockRejectedValue(new ApiError(409, 'The conversation changed.'));
    getBranchMessages.mockResolvedValue({
      messages: [customerOpening, agentReply, otherReply],
    });
    await render([customerOpening]);

    await typeReply(agentReply.content);
    await click('Send reply');

    expect(container.textContent).toContain(
      'The conversation changed. The latest messages have been loaded.',
    );
    expect(shownMessages()).toEqual([
      customerOpening.content,
      agentReply.content,
      otherReply.content,
    ]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('asks for the missing customer reply when a branch is reopened after an agent turn', async () => {
    getBranchMessages.mockResolvedValue({ messages: [customerOpening, agentReply] });
    simulateMessage.mockResolvedValue({ message: customerReply });
    await render([customerOpening, agentReply]);

    expect(container.querySelector('textarea')!.disabled).toBe(true);
    await click('Get customer reply');

    expect(getBranchMessages).toHaveBeenCalledOnce();
    expect(simulateMessage).toHaveBeenCalledExactlyOnceWith('call-1', 'branch-1', {
      expectedLastMessageId: agentReply.id,
    });
    expect(postBranchMessage).not.toHaveBeenCalled();
    expect(shownMessages().at(-1)).toBe(customerReply.content);
  });

  it('does not re-send a reply that was saved before the connection dropped', async () => {
    postBranchMessage.mockRejectedValue(new TypeError('Failed to fetch'));
    getBranchMessages.mockResolvedValue({ messages: [customerOpening, agentReply] });
    await render([customerOpening]);

    await typeReply(agentReply.content);
    await click('Send reply');

    expect(container.textContent).toContain(
      'Your reply is saved. Get the customer reply to continue.',
    );
    expect(shownMessages()).toEqual([customerOpening.content, agentReply.content]);
    expect(postBranchMessage).toHaveBeenCalledOnce();
    expect(simulateMessage).not.toHaveBeenCalled();
  });
});
