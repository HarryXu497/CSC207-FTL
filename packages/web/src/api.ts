import type { Accuracy, ApiErrorBody, WithError } from '@recall/server/entities';
import type {
  AnalyzeAccuracyInputData,
  AnalyzeAccuracyOutputData,
  GetSentimentOutputData,
  ListCallSentimentsOutputData,
  CreateCallInputData,
  CreateCallOutputData,
  ListCallsOutputData,
  GetCallOutputData,
  GetBranchOutputData,
  ListCallBranchesOutputData,
  ListMessagesOutputData,
  CreateBranchInputData,
  CreateBranchOutputData,
  PostMessageInputData,
  PostMessageOutputData,
  SimulateMessageInputData,
  SimulateMessageOutputData,
  UploadDocumentOutputData,
} from '@recall/server/service';

const BASE_URL = '/api';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Makes request and returns response body casted as type T
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);

  if (!(init?.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const body = (await response.json()) as Partial<ApiErrorBody>;
      if (typeof body.error?.message === 'string' && body.error.message.trim()) {
        message = body.error.message;
      }
    } catch {
      // keep the generic message
    }
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

interface CreateCallRequestBody {
  callData: Omit<CreateCallInputData['callData'], 'createdAt'>;
  messageData: CreateCallInputData['messageData'];
}

export interface AccuracyResponse {
  accuracy: Accuracy;
}

function branchPath(callId: string, branchId: string): string {
  return `/calls/${encodeURIComponent(callId)}/branches/${encodeURIComponent(branchId)}`;
}

export function messageStreamUrl(callId: string, branchId?: string): string {
  const path =
    branchId === undefined ? `/calls/${encodeURIComponent(callId)}` : branchPath(callId, branchId);
  return `${BASE_URL}${path}/messages/stream`;
}

// Singleton object for making requests
export const api = {
  /**
   * Uploads one reference document and waits for backend to finish ingestion.
   * @param file - the file that is being uploaded.
   */
  uploadDocument: (file: File) => {
    const body = new FormData();

    body.append('file', file);

    return request<UploadDocumentOutputData>('/documents', {
      method: 'POST',
      body,
    });
  },

  listCalls: (signal?: AbortSignal) =>
    request<WithError<ListCallsOutputData>>('/calls', { signal }),

  getCall: (callId: string, signal?: AbortSignal) =>
    request<WithError<GetCallOutputData>>(`/calls/${encodeURIComponent(callId)}`, { signal }),

  listBranches: (callId: string, signal?: AbortSignal) =>
    request<ListCallBranchesOutputData>(`/calls/${encodeURIComponent(callId)}/branches`, {
      signal,
    }),

  getBranch: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<GetBranchOutputData>(branchPath(callId, branchId), { signal }),

  getCallMessages: (callId: string, signal?: AbortSignal) =>
    request<ListMessagesOutputData>(`/calls/${encodeURIComponent(callId)}/messages`, { signal }),

  getBranchMessages: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<ListMessagesOutputData>(`${branchPath(callId, branchId)}/messages`, { signal }),

  createBranch: (callId: string, body: Omit<CreateBranchInputData, 'callId'>) =>
    request<CreateBranchOutputData>(`/calls/${encodeURIComponent(callId)}/branches`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  postBranchMessage: (
    callId: string,
    branchId: string,
    body: PostMessageInputData['messageData'],
  ) =>
    request<PostMessageOutputData>(`${branchPath(callId, branchId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  simulateMessage: (
    callId: string,
    branchId: string,
    body: Pick<SimulateMessageInputData, 'expectedLastMessageId'>,
  ) =>
    request<SimulateMessageOutputData>(`${branchPath(callId, branchId)}/simulate`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getCallSentiment: (callId: string, signal: AbortSignal) =>
    request<WithError<GetSentimentOutputData>>(`/calls/${encodeURIComponent(callId)}/sentiment`, {
      signal,
    }),

  analyzeCallSentiment: (callId: string, signal: AbortSignal) =>
    request<WithError<ListCallSentimentsOutputData>>(
      `/calls/${encodeURIComponent(callId)}/sentiment`,
      { method: 'POST', signal },
    ),

  getBranchSentiment: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<ListCallSentimentsOutputData>(`${branchPath(callId, branchId)}/sentiment`, { signal }),

  analyzeBranchSentiment: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<ListCallSentimentsOutputData>(`${branchPath(callId, branchId)}/sentiment`, {
      method: 'POST',
      signal,
    }),

  getBranchAccuracy: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<AccuracyResponse>(`${branchPath(callId, branchId)}/accuracy`, { signal }),

  getCallAccuracy: (callId: string, signal?: AbortSignal) =>
    request<AccuracyResponse>(`/calls/${encodeURIComponent(callId)}/accuracy`, { signal }),

  analyzeBranchAccuracy: (callId: string, branchId: string, signal?: AbortSignal) =>
    request<AccuracyResponse>(`${branchPath(callId, branchId)}/accuracy`, {
      method: 'POST',
      signal,
    }),

  analyzeCallAccuracy: (callId: string, signal?: AbortSignal) =>
    request<AccuracyResponse>(`/calls/${encodeURIComponent(callId)}/accuracy`, {
      method: 'POST',
      signal,
    }),

  createCall: (body: CreateCallRequestBody) =>
    request<WithError<CreateCallOutputData>>('/calls', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  analyzeAccuracy: (body: AnalyzeAccuracyInputData) =>
    request<AnalyzeAccuracyOutputData>('/accuracy/analyze', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};
