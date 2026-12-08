# ReCall

A CSC207H1 Fall 2026 Project, for the [Focus in Technology Leadership](https://www.technologyleadershipinitiative.com/), partnered with [**Genesys**](https://www.genesys.com/)

Genesys produces customer experience software that helps contact centers manage everything they could need. The problem domain we were given was to create a software that could help call center agents improve their performance. ReCall does this by simulating customers from agents' past conversations, allowing them to revisit real interactions, identify areas for improvement, and practice alternative responses to moments they found challenging. By grounding training in actual customer interactions, ReCall provides a more personalized and relevant learning experience than generic training examples.

Built by Shayan Bhatti, Kayla Lin, Cade McNelly, Harry Xu, Caellum Yip Hoi-Lee

## Table of Contents
* [Code Architecture](#code-architecture)
  * [Sentiment](#sentiment)
  * [Accuracy](#accuracy)
  * [Customer Simulation](#customer-simulation)  
* [System Architecture](#system-architecture)
* [Brief User Guide](#brief-user-guide)
* [Hosting/Installation Instructions](#hosting--installation-instructions)
  * [Uploading Documents](#uploading-documents)

## Code Architecture
The diagram below illustrates the high-level module structure and dependency flow of the CSC207-FTL monorepo, splitting the application into a React/TypeScript frontend (packages/web) and a layered Node.js/TypeScript backend (packages/server). Below that is further descriptions of the main technical features of ReCall - Sentiment, Accuracy, and Simulation

```mermaid
flowchart TD
    subgraph WEB["packages/web/src"]
        PAGES["Web Pages"]
        UI["React Components"]
        CLIENT["Hooks & API Client"]

        PAGES --> UI
        PAGES --> CLIENT
    end

    subgraph SERVER["packages/server/src"]
        HTTP["server/ (upload middleware, routers, etc.)"]
        SVC["service/ (Controllers & Use Cases)"]
        ENT["entities/ & config/ (Domain models & settings)"]
        REPO["repository/ (database, sentiment\n simulation, accuracy)"]

        HTTP --> SVC
        SVC --> ENT
        SVC --> REPO
    end

    CLIENT <-->|"HTTP / SSE"| HTTP
```

### Sentiment
ReCall runs GoEmotions and VAD-BERT locally on transcript text. GoEmotions
classifies emotion cues, and VAD-BERT estimates valence and arousal. The app
plots the resulting sentiment score per message from 0 to 100 for each speaker.

`POST /api/calls/:callId/sentiment` analyzes a stored call and saves the result.
`GET` on the same path reads it back. The branch routes use the branch transcript
and save the result under its branch ID. Deleting the call or branch deletes its
saved result. If the models are missing, analysis returns `503`.

### Accuracy
Accuracy checks whether an agent’s statements agree with the ingested knowledge-base documents; it does not verify whether those documents are true. The system extracts checkable claims in the conversation, retrieves relevant document excerpts, judges each claim against that evidence, and classifies useful documents as required or recommended. It verifies cited quotes against retrieved text before accepting evidence.

The score is a 0–100 weighted average: supported claims earn full credit, unsupported claims half, and contradicted claims none. Claims backed by required documents count double; non-verifiable claims are excluded. If there are no checkable claims, the score is null. Accuracy can analyze a submitted transcript without saving it, or analyze and store results for a call or practice branch.

### Customer Simulation
Customer simulation generates the next customer message in a saved practice branch. The server combines the branch history with relevant policy documents retrieved from Chroma, then uses an LLM to generate and save the reply. If context retrieval from policy documents is unavailable, it can continue from the practice transcript; the original call remains unchanged.

## System Architecture

```mermaid
flowchart LR
    WEB["Web Client\n(packages/web)"]

    subgraph SERVER["Backend Server (packages/server)"]
        HTTP["HTTP Layer\n(Middleware & Routers)"]
        SVC["Service Layer\n(Controllers & Interactors)"]
        ENT["Domain Entities"]
        REPO["Repositories & Integrations\n(DB, RAG, Simulation, Accuracy, Sentiment)"]

        HTTP --> SVC
        SVC --> ENT
        SVC --> REPO
    end

    DB[("Firestore / In-Memory")]
    VEC[("Chroma Vector Store")]
    AI["LLMs & Transformers"]

    WEB <-->|"REST & Streaming"| HTTP
    REPO <--> DB
    REPO <--> VEC
    REPO <--> AI
```
For more details on the server architecture, see [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md)

### Database Structure

#### Calls (Firestore / in-memory)

##### Call

| Field          | Type        | Description                                     |
| -------------- | ----------- | ----------------------------------------------- |
| `topic`        | string      | Short title of the call                         |
| `id`           | string      | A unique identifier for the call                |
| `customerName` | string      | Name of the customer on the call                |
| `createdAt`    | timestamp   | An ISO timestamp of when the call was uploaded  |


##### Message
 
| Field      | Type      | Description                                 |
| ---------- | --------- | ------------------------------------------- |
| `id`       | string    | A unique identifier for the message         |
| `role`     | string    | Who sent the message: 'agent' or 'customer' |
| `content`  | string    | The message content                         |
| `createdAt`| timestamp | When the message was sent                   |

##### Branch
The `Branch` entity extends the `Call` entity. Below are the additional fields.

| Field         | Type        | Description                                  |
| ------------- | ----------- | -------------------------------------------- |
| `parentId`    | string      | The id of the call this branch belongs to    |
| `branchIndex` | int         | Index in the call's messages where it starts |

#### Sentiment

Defined in `packages/server/src/entities/sentiment`. Saved in Firestore as `sentiment/{callId}` with one field, `messageSentiments`.

| Field      | Type              | Description                                      |
| ---------- | ----------------- | ------------------------------------------------ |
| `messageId`| string            | The id of the message this sentiment refers to   |
| `result`   | `SentimentResult` |  Either reports successful, with a score from -1 to +1, or reports unsuccessful with a reason (`empty` \| `not_a_string` \| `too_long`) |

#### Documents (Chroma vector store)

Reference documents (`.txt`, `.md`, `.pdf`) are ingested by `ChromaIngestor` for retrieval (RAG). Each file in the source directory is split into chunks, embedded, and stored in a Chroma collection.

| Field       | Description                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `id`        | `{source}::{n}`, where `source` is the file path and `n` is the chunk's index within that file |
| `document`  | The chunk's text                                                                               |
| `embedding` | Vector produced by the configured embeddings model                                             |
| `metadata`  | Loader metadata for the chunk, including `source` (the originating file path)                  |

#### Accuracy

Defined in `packages/server/src/entities/accuracy`. `score` can be `null`.

| Field             | Type                 | Description                                                                  |
| ----------------- | -------------------- | ---------------------------------------------------------------------------- |
| `score`           | number \| null       | 0-100, or `null` when the agent made no checkable claims                     |
| `counts`          | `Record<Verdict, n>` | How many claims got each verdict                                             |
| `claims`          | `ClaimResult[]`      | One entry per checked agent claim                                            |
| `documents`       | `AccuracyDocuments`  | `{ required: DocumentFinding[], recommended: DocumentFinding[] }`            |
| `claimsTruncated` | boolean              | `true` if the call had more claims than the limit (20), so some were skipped |
| `promptVersion`   | string               | Version of the prompts that produced this result                             |
| `analyzedAt`      | string               | ISO 8601 timestamp                                                           |

`ClaimResult`: `messageIndex` (number), `text` (string), `verdict` (`supported` \| `contradicted` \| `unsupported` \| `not_verifiable`), `confidence` (0-1), `explanation` (string), `evidence` (`{ source, quote }` or `null`; present only when the quote was verified in the retrieved document).

`DocumentFinding`: `source` (file path), `reason` (string), `usedByAgent` (boolean).

The analysed transcript is a list of `TranscriptMessage`: the `role` and `content` of a `Message`.


## Brief User Guide

### 1. Manage Reference Documents
* Open **Documents** to upload and manage reference files used for retrieval-augmented responses and accuracy checks.
* Keep policy, product, and troubleshooting documents up to date before running practice calls or evaluations.

### 2. Start or Resume a Call Analysis / Practice
* Go to **Calls** to view existing calls or select **Import Call** to upload a call transcript.
* Check **Sentiment** scores and the **Accuracy** panel to assess the call and identify mistakes or shortcomings.
* Send replies during a live session; the simulated customer responds over streaming messages (`useMessageStream`) while sentiment and accuracy panels update alongside the thread.

### 3. Branch and Practice Replies
* Click **Practice from Here** to test a different response from that point in the call
* Type in an alternative reply, and converse with a simulated agent based on the call up to the point of branching.
* **Analyze Sentiment** or **Analyze Accuracy** during the branch to get scores and feedback.
* Create new branches or switch between existing branches to compare how alternative replies change customer tone and call resolution.

## Hosting / Installation Instructions
### Run it

Needs **Node 20+** (`node -v`). Nothing else — no database to install, no cloud
account.

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Two demo calls are loaded; add one with the form.

|                   |                                    |
| ----------------- | ---------------------------------- |
| Web app           | <http://localhost:5173>            |
| API               | <http://localhost:4000/api/calls>  |
| Is the API alive? | <http://localhost:4000/api/health> |

### API Commands

| Command             | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | API + web app together                                |
| `npm test`          | Run the tests                                         |
| `npm run lint`      | ESLint                                                |
| `npm run format`    | Prettier                                              |
| `npm run typecheck` | TypeScript, no output emitted                         |
| `npm run check`     | format + lint + typecheck + test — run before pushing |
| `npm run build`     | Production web bundle into `packages/web/dist/`       |

### Storage

Defaults to an in-memory `Map`, so the app runs with no setup and resets on
restart. Both implementations satisfy the same `CallRepository` interface, so
switching is one environment variable and no code change:

```bash
cp packages/server/.env.example packages/server/.env
# then set DATA_BACKEND=firestore and add your Firebase project id + key path
```

### API Key Endpoints 

| Method | Path                                              | Body                                         | Returns                                                                                      |
| ------ | ------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/api/health`                                     | —                                            | `{ status, backend }`                                                                        |
| GET    | `/api/calls`                                      | —                                            | `{ calls: Call[] }`                                                                          |
| POST   | `/api/calls`                                      | `{ callData, messageData }`                  | `201 { call }`                                                                               |
| POST   | `/api/accuracy/analyze`                           | `{ messages, topic? }`                       | `200 { accuracy }` (`503` if not configured, `502` on unusable model output)                 |
| POST   | `/api/documents`                                  | Multipart form data: `file`                  | `201 { document }`                                                                           |
| POST   | `/api/calls/:callId/accuracy`                     | none (analyzes the stored transcript)        | `200 { accuracy }`, saved under the call (`404` unknown call, `503`, `502` as above)         |
| GET    | `/api/calls/:callId/accuracy`                     | none                                         | `200 { accuracy }`, or `404` if the call has not been analyzed                               |
| POST   | `/api/calls/:callId/sentiment`                    | none (analyzes the stored transcript)        | `200 { messageSentiments }`, saved under the call (`404` unknown call, `503` without models) |
| GET    | `/api/calls/:callId/sentiment`                    | none                                         | `200 { messageSentiments }`, or `404` if the call has not been analyzed                      |
| POST   | `/api/calls/:callId/branches/:branchId/accuracy`  | none (analyzes the stored branch transcript) | `200 { accuracy }`, saved under the branch (`404` unknown branch, `503`, `502` as above)     |
| GET    | `/api/calls/:callId/branches/:branchId/accuracy`  | none                                         | `200 { accuracy }`, or `404` if the branch has not been analyzed                             |
| POST   | `/api/calls/:callId/branches/:branchId/sentiment` | none (analyzes the stored branch transcript) | `200 { messageSentiments }`, saved under the branch                                          |
| GET    | `/api/calls/:callId/branches/:branchId/sentiment` | none                                         | `200 { messageSentiments }`, or `404` if the branch has not been analyzed                    |


### Uploading Documents
`POST /api/documents` accepts one file as `multipart/form-data`, using the field
name `file`.

Allowed filename extensions are `.txt`, `.md`, and `.pdf` (case-insensitive).
The maximum file size is **10 MiB (10,485,760 bytes)**.

Set `RAG_ENABLED=true` and `OPENAI_API_KEY` in `packages/server/.env` and start
Chroma (`CHROMA_URL` defaults to `http://localhost:8000`). Successful uploads are
ingested before `201` is returned; `document.chunksStored` reports the chunk count.

Multer receives and saves the file. `DocumentsController` maps the upload to
plain input data for `UploadDocumentInteractor`, which uses an output boundary
to pass the result to `UploadDocumentPresenter`. The presenter sends the HTTP
response. The use case's input, output, interactor, and presenter are in
`packages/server/src/service/documents/UploadDocument/`.

#### Upload Errors

| Status | Meaning                                                           |
| ------ | ----------------------------------------------------------------- |
| 400    | Missing or invalid upload, or a document with no ingestible text. |
| 413    | File exceeds the 10 MiB size limit.                               |
| 415    | Unsupported filename extension.                                   |
| 503    | Document ingestion is disabled.                                   |
| 500    | Unexpected server or storage failure.                             |

Errors use the shape `{ "error": { "message": "..." } }`.

#### Recommended Documents for Knowledge Base

The accuracy analysis, as well as the customer simulation can only find documents that were ingested, so coverage matters.

| Priority    | Document types                                                                                                                                                                                 | Why                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Required    | Policies (returns, refunds, cancellations, privacy), pricing and fees, eligibility rules, procedures and SOPs, product or service specifications, compliance scripts and mandatory disclosures | Facts the agent must get right; errors cause real harm        |
| Recommended | FAQs, troubleshooting guides, escalation paths, tone and style guides, promotions, past resolved cases                                                                                         | Improve answers and coaching, but are not the source of truth |

Prefer one topic per file and descriptive file names, because the file path is what is shown as the evidence source.

