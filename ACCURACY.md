The accuracy metric answers: **did the agent say things that agree with our knowledge base?** It checks what the agent said against the RAG documents. It does not check whether those documents are true in the real world, so it is only as good as the knowledge base behind it.

## Flow

```
transcript ──► 1. Extract   LLM lists the checkable claims the agent made
                    │
                    ▼
               2. Retrieve  RAG returns knowledge-base chunks for each claim
                    │       (and for each customer question, to find documents the agent should have used)
                    ▼
               3. Judge     LLM rules on each claim using ONLY those chunks.
                    │       supported / contradicted / unsupported / not_verifiable, with a quote.
                    │       Code checks the quote really appears in the chunk, otherwise the
                    │       verdict is downgraded to unsupported.
                    ▼
               4. Classify  LLM sorts the retrieved documents into required / recommended
                    │
                    ▼
               5. Score     plain code, no LLM: a 0-100 weighted average of the verdicts
```

- **Input:** the call's `messages` (each a `{ role, content }` with role `agent` or `customer`) and an optional `topic`.
- **Output:** an `Accuracy` object (see [Database Structure](#accuracy-1)).
- **RAG interaction:** read-only. It calls `search(query, limit)` on a `Retriever` and never writes to the knowledge base, so `ChromaRetriever` or `InMemoryRetriever` both work.
- **Endpoint:** `POST /api/accuracy/analyze` takes a transcript and returns the result without storing it. `POST /api/calls/:callId/accuracy` analyzes a stored call and saves the result (Firestore `accuracy/{callId}`, or memory), and `GET` on the same path reads it back; deleting a call deletes its result. Branches work the same way under `/api/calls/:callId/branches/:branchId/accuracy` (stored under `accuracy/{branchId}`), using the same use case with the branch's message collection. If no accuracy repository is configured, the saved-result routes answer `503`. Set `OPENAI_API_KEY` (and the `CHROMA_*` settings) in `packages/server/.env` to enable it; without a key it answers `503`.
- **Limits:** at most 200 messages and 30,000 characters of message text per request (`400` otherwise). JSON bodies over 100 KB get `413`, and unreadable JSON gets `400`.

## Code

The metric follows the same layers as the rest of the server:

| Layer        | Where                                     | What                                                                                        |
| ------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `entities`   | `entities/accuracy/`                      | Claim and result types, and `scoring.ts` (the scoring rules)                                |
| `repository` | `repository/llm/`                         | `LlmClient` port, its LangChain adapter, and `completeJson` (validated JSON)                |
| `repository` | `repository/accuracy/`                    | `AccuracyAnalyzer` port and `LlmAccuracyAnalyzer`: prompts, schemas, RAG lookups            |
| `service`    | `service/accuracy/AnalyzeAccuracy/`       | The use case: input/output boundaries, the interactor (scoring) and the presenter           |
| `service`    | `service/accuracy/AnalyzeStoredAccuracy/` | The use case for a stored call or branch: loads it, checks the transcript, saves the result |
| `service`    | `service/accuracy/controller.ts`          | Request parsing and routing                                                                 |
| `server`     | `routes.ts`, `index.ts`                   | Mounts the controller; builds the OpenAI and Chroma adapters from the environment           |

All prompts are in `repository/accuracy/prompts.ts` and carry a `PROMPT_VERSION`.

## Scoring

| Verdict          | Credit | Meaning                                                    |
| ---------------- | ------ | ---------------------------------------------------------- |
| `supported`      | 1      | The documents clearly confirm the claim                    |
| `unsupported`    | 0.5    | The documents neither confirm nor contradict it            |
| `contradicted`   | 0      | The documents say something different                      |
| `not_verifiable` | -      | Not a checkable fact (or could not be judged); not counted |

`score` is the weighted average of the credits, scaled to 0-100. A claim backed by a **required** document counts double. If the agent made no checkable claims, `score` is `null` (nothing to score), not 0.

## Required and recommended documents

For every call, the documents the knowledge base returns are sorted by how much the agent needed them. This is judged from what the **customer asked for**, not from what the agent happened to say.

| Role           | Meaning                                                                                                                                   | Effect                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `required`     | The agent must state this document's content correctly to resolve the customer's issue (the governing policy, price, rule, or procedure). | Claims backed by it weigh double in the score             |
| `recommended`  | Relevant and useful (background, related options, tips), but the issue can be resolved without it.                                        | Reported as coaching suggestions; never changes the score |
| _(irrelevant)_ | Not useful for this customer's issue.                                                                                                     | Dropped from the result                                   |

Each listed document also has `usedByAgent`: whether at least one of the agent's claims was supported or contradicted by it. A **required document with `usedByAgent: false`** means the agent never touched something they needed to, which is the clearest signal for coaching.
