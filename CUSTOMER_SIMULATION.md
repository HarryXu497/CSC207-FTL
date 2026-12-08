Simulation generates the next customer message in a practice branch. The user plays
the agent. The server loads the saved branch history, retrieves relevant company
documents, asks the LLM for a customer reply, and saves that reply to the branch.

Open **Simulate a branch** from Call Analysis to choose a point on the timeline and
preview the messages that will be copied. **Start practice** takes you to the saved
branch, where you can reply, reopen the conversation, and run accuracy and sentiment
analysis. Both features use the same Chroma collection and embedding model for
policy retrieval. If retrieval is unavailable, simulation can continue from the
practice transcript. Accuracy requires indexed policy evidence.

#### Run practice with both analyses

Recommended to use Node 24. From the repo root, run `npm ci`. Copy
`packages/server/.env.example` to `packages/server/.env` if needed, then set your
server's `OPENAI_API_KEY`. Customer simulation uses `gpt-4o-mini` by default.
`SIMULATION_MODEL` can override the chat model, and `SIMULATION_ENABLED=false`
turns customer simulation off. Remove that line from older local configurations
if you want customer replies enabled.

With the Hugging Face `hf` CLI installed, run `npm run models:download` once.
The server loads the models installed in `packages/server/models` on startup.
Set `MODEL_DIR` only if you keep the models in a different directory.

For policy-backed accuracy, start Chroma in a separate terminal from the repo root.
Set `CHROMA_URL=http://127.0.0.1:8000` in the server's `.env` for this local instance.

```sh
chroma run --path ./chroma-data --host 127.0.0.1 --port 8000
```

From the repo root, index a directory of `.txt`, `.md`, or `.pdf` policy files.
Indexing uses the same Chroma collection and embedding model as the server.

```sh
npm run rag:ingest -- /path/to/policies
```

Run `npm run dev` from the repo root. Import a transcript, choose **Simulate a
branch** from Call Analysis, and select the agent reply to replace. Send a new
reply containing a statement covered by a policy document. After the customer
replies, select **Analyze sentiment** and **Analyze accuracy**. Expand **Claim
feedback** to see supporting evidence. Reopen the branch to see the saved results.

Create a practice branch before the selected original response:

```http
POST /api/calls/:callId/branches
Content-Type: application/json

{ "branchIndex": 1 }
```

`branchIndex` is the selected message's zero-based index. Only earlier messages are
copied, so index `0` starts an empty practice conversation. Write a new agent reply
to replace the selected response and continue the practice conversation.

Save the user's agent message to the branch, then send its saved message ID:

```http
POST /api/calls/:callId/branches/:branchId/simulate
Content-Type: application/json

{ "expectedLastMessageId": "saved-agent-message-id" }
```

Success returns `201 { message }`, including the saved customer message's ID and
timestamp. The original call transcript is unchanged. A stale expected message or a
conversation changed during generation returns `409`. Disabled simulation returns
`503`; no external API calls are made until a simulation request is processed.

Overlapping requests for the same saved agent message share one pending generation
within a server instance. Success and failure both release that pending request, so
a failed generation can be retried. This does not coordinate model calls across
multiple server instances; the database guard still prevents duplicate customer saves.
