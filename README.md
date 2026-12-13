### License & Credits

This repository is licensed under the MIT License, except for the valence scoring component, which uses the NRC Valence, Arousal, and Dominance (VAD) Lexicon (This is clearly specified in the source code). The NRC-VAD Lexicon is subject to its own licensing terms, outlined here: https://saifmohammad.com/WebPages/nrc-vad.html.
As per the terms of use, we formally acknowledge that this application makes use of the NRC-VAD Lexicon (https://saifmohammad.com/WebPages/nrc-vad.html), created by Saif M. Mohammad at the National Research Council Canada (NRC). His Contact: saif.mohammad@nrc-cnrc.gc.ca

# ReCall

A CSC207H1 Fall 2026 Project, for the [Focus in Technology Leadership](https://www.technologyleadershipinitiative.com/), partnered with [**Genesys**](https://www.genesys.com/)

Genesys produces customer experience software that helps contact centers manage everything they could need. The problem domain we were given was to create a software that could help call center agents improve their performance. ReCall does this by simulating customers from agents' past conversations, allowing them to revisit real interactions, identify areas for improvement, and practice alternative responses to moments they found challenging. By grounding training in real calls agents have handled, ReCall provides a more personalized and relevant learning experience than generic training examples.

Built by Shayan Bhatti, Kayla Lin, Cade McNelly, Harry Xu, Caellum Yip Hoi-Lee.

**For CSC207 TAs and Professor:** Click [here](https://drive.google.com/drive/folders/1TSrbbyS9X554y7UoU4XGNAzyd9fk2_1Y?usp=drive_link) for necessary demo credentials.

## Table of Contents

- [Brief User Guide](#brief-user-guide)
- [Hosting / Installation Instructions](#hosting--installation-instructions)
  - [Prerequisites](#prerequisites)
  - [Turn on the AI features](#4-turn-on-the-ai-features)
  - [Environment Variables](#environment-variables)
  - [Troubleshooting](#troubleshooting)
  - [Uploading Documents](#uploading-documents)
- [Technical Overview](#technical-overview)
  - [Sentiment](#sentiment)
  - [Accuracy](#accuracy)
  - [Customer Simulation](#customer-simulation)
- [System Architecture](#system-architecture)
- [Clean Architecture and Usecases](#clean-architecture)
  - [User Stories](#user-stories)
  - [Database Usecases](#database-usecases)
  - [Sentiment Usecases](#sentiment-usecases)
  - [Accuracy Usecases](#accuracy-usecases)
  - [Simulation Usecases](#simulation-usecases)
- [Database Structure](#database-structure)

## Brief User Guide

### 1. Manage Reference Documents

- Open **Documents** to upload and manage reference files used for retrieval-augmented responses and accuracy checks.
- Keep policy, product, and troubleshooting documents up to date before running practice calls or evaluations.
  ![Upload Document Page](readme_assets/ReCall%20-%20Document%20Upload%20Page.png)

### 2. Start or Resume a Call Analysis / Practice

- Go to **Calls** to view existing calls or select **Import Call** to upload a call transcript.
  ![Calls Page](readme_assets/ReCall%20-%20Calls%20Page.png)

- Check **Sentiment** scores and the **Accuracy** panel to assess the call and identify mistakes or shortcomings.
  ![Call Analysis Page](readme_assets/ReCall%20-%20Call%20Analysis%20Page.png)

### 3. Branch and Practice Replies

- Click **Practice from Here** to test a different response from that point in the call.
- Type in an alternative reply, and converse with a simulated customer based on the call up to the point of branching.
- **Analyze Sentiment** or **Analyze Accuracy** during the branch to get scores and feedback.
- Create new branches or switch between existing branches to compare how alternative replies change customer tone and call resolution.
  ![Branch Simulation Page](readme_assets/ReCall%20-%20Branch%20Simulation%20Page.png)

## Hosting / Installation Instructions

ReCall runs as two local processes: an Express API on port `4000` and a React web app on port `5173`. Browsing calls, branching and practising need only Node. Each AI feature needs some extra setup, so you can switch on only the features you want:

| Feature                                                              | What it needs                                  |
| -------------------------------------------------------------------- | ---------------------------------------------- |
| Calls, branches and practice messages                                | Node.js only                                   |
| [Sentiment analysis](#sentiment-analysis-setup)                      | Sentiment models downloaded once (Python `hf`) |
| [Customer simulation](#customer-simulation-setup)                    | An OpenAI API key                              |
| [Accuracy and document uploads](#accuracy-and-document-upload-setup) | An OpenAI API key and a running Chroma server  |
| [Saving data between restarts](#firestore-setup)                     | A Firebase project with Firestore              |

### Prerequisites

- **Node.js 20 or later** (24 recommended) and npm. Check with `node -v`.
- **Git**, to clone the repository.
- **Python 3 and pip**, only for the sentiment models and Chroma.
- **An OpenAI API key**, only for simulation, accuracy and document uploads.
- **A Firebase project**, only if you want data to persist.

### 1. Clone and install

```bash
git clone https://github.com/HarryXu497/CSC207-FTL.git
cd CSC207-FTL
npm ci
```

### 2. Create the server's environment file

All server settings live in `packages/server/.env`. Start from the example file:

```bash
cp packages/server/.env.example packages/server/.env
```

On Windows PowerShell, use `Copy-Item packages/server/.env.example packages/server/.env`. The `.env` file is gitignored, so your keys are never committed.

### 3. Start the app

```bash
npm run dev
```

Open <http://localhost:5173>. With the default settings, calls are stored in memory: two sample calls are loaded, and everything resets when the server restarts.

The server prints which features are on when it starts. With no extra setup, you will see:

```
  ReCall API running
  -> http://localhost:4000/api/health
  storage: memory (resets on restart)
  simulation: disabled
  sentiment: disabled (run npm run models:download and restart)
  accuracy: disabled (no OPENAI_API_KEY)
```

|                   |                                    |
| ----------------- | ---------------------------------- |
| Web app           | <http://localhost:5173>            |
| API               | <http://localhost:4000/api/calls>  |
| Is the API alive? | <http://localhost:4000/api/health> |

Restart `npm run dev` after changing `.env` or downloading models.

### 4. Turn on the AI features

#### Sentiment analysis setup

Sentiment runs two models locally ([GoEmotions](https://huggingface.co/SamLowe/roberta-base-go_emotions) and [VAD-BERT](https://huggingface.co/RobroKools/vad-bert)), so it needs no API key. Install the Hugging Face CLI, then download the models once:

```bash
pip install -U huggingface_hub
npm run models:download
```

The models are saved to `packages/server/models`. Set `MODEL_DIR` only if you keep them somewhere else.

#### Customer simulation setup

Add your OpenAI key to `packages/server/.env`:

```bash
OPENAI_API_KEY=sk-...
```

Simulation uses `gpt-4o-mini` by default; set `SIMULATION_MODEL` to use another model, or `SIMULATION_ENABLED=false` to turn it off. Simulation works without Chroma, but the simulated customer is more realistic when company documents are indexed (see the next step).

#### Accuracy and document upload setup

Accuracy checks the agent's statements against your company documents, which are stored in a Chroma vector database. Install and start Chroma in a separate terminal from the repository root:

```bash
pip install chromadb
chroma run --path ./chroma-data --host 127.0.0.1 --port 8000
```

Then add these lines to `packages/server/.env`:

```bash
OPENAI_API_KEY=sk-...
CHROMA_URL=http://127.0.0.1:8000
RAG_ENABLED=true
```

Add documents in either of two ways:

- Upload them one at a time from the **Documents** page in the web app (see [Uploading Documents](#uploading-documents)).
- Index a whole folder of `.txt`, `.md` or `.pdf` files from the command line:

  ```bash
  npm run rag:ingest -- /path/to/policies
  ```

See [Recommended Documents for Knowledge Base](#recommended-documents-for-knowledge-base) for what to include.

#### Firestore setup

By default, data is kept in memory and lost on restart. To keep it, store it in Firebase Firestore:

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and add a Firestore database.
2. Go to **Project settings → Service accounts → Generate new private key**, and save the file as `packages/server/serviceAccount.json`. This file is gitignored; never commit it.
3. Add these lines to `packages/server/.env`:

   ```bash
   DATA_BACKEND=firestore
   FIREBASE_PROJECT_ID=your-project-id
   GOOGLE_APPLICATION_CREDENTIALS=./serviceAccount.json
   ```

Firestore starts empty; import a call from the **Calls** page to begin. All storage implementations satisfy the same repository interfaces, so switching backends needs no code change.

### Environment Variables

All variables go in `packages/server/.env`. Every one is optional.

| Variable                         | Default                  | What it does                                                               |
| -------------------------------- | ------------------------ | -------------------------------------------------------------------------- |
| `PORT`                           | `4000`                   | API port. The web app expects `4000`, so change it only for the API alone. |
| `DATA_BACKEND`                   | `memory`                 | `memory` (resets on restart) or `firestore`                                |
| `FIREBASE_PROJECT_ID`            |                          | Firebase project ID, when `DATA_BACKEND=firestore`                         |
| `GOOGLE_APPLICATION_CREDENTIALS` |                          | Path to the Firebase service account key                                   |
| `OPENAI_API_KEY`                 |                          | Turns on simulation and accuracy; required for document uploads            |
| `SIMULATION_ENABLED`             | on when a key is set     | Set to `false` to turn customer simulation off                             |
| `SIMULATION_MODEL`               | `gpt-4o-mini`            | Chat model for the simulated customer                                      |
| `ACCURACY_MODEL`                 | `gpt-4o-mini`            | Chat model for accuracy checks                                             |
| `RAG_ENABLED`                    | `false`                  | Set to `true` to turn on document uploads                                  |
| `CHROMA_URL`                     | `http://localhost:8000`  | Chroma server address (no path)                                            |
| `CHROMA_COLLECTION`              | `documents`              | Chroma collection that holds the documents                                 |
| `RAG_EMBEDDING_MODEL`            | `text-embedding-3-small` | OpenAI embedding model for documents                                       |
| `MODEL_DIR`                      | `models`                 | Folder holding the sentiment models                                        |

### Commands

Run these from the repository root.

| Command                          | What it does                                          |
| -------------------------------- | ----------------------------------------------------- |
| `npm run dev`                    | API + web app together                                |
| `npm run models:download`        | Download the sentiment models (once)                  |
| `npm run rag:ingest -- <folder>` | Index a folder of documents into Chroma               |
| `npm test`                       | Run the tests                                         |
| `npm run lint`                   | ESLint                                                |
| `npm run format`                 | Prettier                                              |
| `npm run typecheck`              | TypeScript, no output emitted                         |
| `npm run check`                  | format + lint + typecheck + test — run before pushing |
| `npm run build`                  | Production web bundle into `packages/web/dist/`       |

### Troubleshooting

| Problem                                                   | Fix                                                                                    |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `sentiment: disabled` at startup                          | Run `npm run models:download`, then restart.                                           |
| `simulation: disabled` or `accuracy: disabled` at startup | Set `OPENAI_API_KEY` in `packages/server/.env`, then restart.                          |
| Uploads or accuracy analysis return `503`                 | Set `RAG_ENABLED=true` and `OPENAI_API_KEY`, and check that Chroma is running.         |
| `CHROMA_URL must be an HTTP(S) origin...`                 | Use only the address, such as `http://127.0.0.1:8000`, with no path.                   |
| `OPENAI_API_KEY is required when ...`                     | A feature was switched on without a key. Add the key or remove the setting.            |
| `chroma` or `hf` is not recognized                        | Install it with pip (above), and check that Python's scripts folder is on your `PATH`. |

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

## Technical Overview

Below is a description of the main three technical features of ReCall: sentiment, accuracy, and simulation.

### Sentiment

ReCall runs GoEmotions and VAD-BERT locally on transcript text. GoEmotions classifies emotion cues, and VAD-BERT estimates valence and arousal. The app plots the resulting sentiment score per message from 0 to 100 for each speaker.

`POST /api/calls/:callId/sentiment` analyzes a stored call and saves the result. `GET` on the same path reads it back. The branch routes use the branch transcript and save the result under its branch ID. Deleting the call or branch deletes its saved result. If the models are missing, analysis returns `503`.

### Accuracy

Accuracy checks whether an agent’s statements agree with the ingested knowledge-base documents; it does not verify whether those documents are true. The system extracts checkable claims in the conversation, retrieves relevant document excerpts, judges each claim against that evidence, and classifies useful documents as required or recommended. It verifies cited quotes against retrieved text before accepting evidence.

The score is a 0–100 weighted average: supported claims earn full credit, unsupported claims half, and contradicted claims none. Claims backed by required documents count double; non-verifiable claims are excluded. If there are no checkable claims, the score is null. Accuracy can analyze a submitted transcript without saving it, or analyze and store results for a call or practice branch.

For more details, see [ACCURACY.md](./ACCURACY.md)

### Customer Simulation

Customer simulation generates the next customer message in a saved practice branch. The server combines the branch history with relevant policy documents retrieved from Chroma, then uses an LLM to generate and save the reply. If context retrieval from policy documents is unavailable, it can continue from the practice transcript. The original call remains unchanged.

For more details, see [CUSTOMER_SIMULATION.md](./CUSTOMER_SIMULATION.md)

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

For more details on the server architecture, see [SERVER_ARCHITECTURE.md](./SERVER_ARCHITECTURE.md)

## Clean Architecture and Usecases

### User Stories

ReCall is built around these goals:

1. **Review past calls.** As a call-center agent, I want to import and browse my past call transcripts so that I can revisit real conversations I've had.
2. **Understand customer sentiment.** As an agent, I want to see how the customer's mood changed throughout a call so that I can spot the moments where the conversation went well or badly.
3. **Check my accuracy.** As an agent, I want my answers checked against company policy so that I know where I gave customers wrong or incomplete information.
4. **Keep reference material up to date.** As a team lead, I want to upload policy and product documents so that accuracy checks and simulated customers are based on our real, current information.
5. **Practise a different response.** As an agent, I want to restart a past call from any moment and try a different reply, with a realistic simulated customer responding, so that I can practise handling difficult situations.
6. **Compare my attempts.** As an agent, I want to switch between my practice attempts and compare their sentiment and accuracy so that I can see which approach worked best.

A single use case slices looks like the following in our codebase:

```
`HTTP Router` → `Controller (InputData)` → `Interactor` ↔ `Repository / AI` → `Presenter (OutputData)` → `HTTP Response`
```

All routes use the `/api` prefix. `:callId` and `:branchId` are path parameters.

### Database Usecases

| Use case        | Method   | API path                                                | Purpose                                                         |
| --------------- | -------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| Calls           | `POST`   | `/api/calls`                                            | Create a call with its initial messages                         |
| Calls           | `GET`    | `/api/calls`                                            | List calls                                                      |
| Calls           | `GET`    | `/api/calls/:callId`                                    | Get a call                                                      |
| Calls           | `DELETE` | `/api/calls/:callId`                                    | Delete a call                                                   |
| Branches        | `POST`   | `/api/calls/:callId/branches`                           | Create a branch from a call (`branchIndex` in the request body) |
| Branches        | `GET`    | `/api/calls/:callId/branches`                           | List a call’s branches                                          |
| Branches        | `GET`    | `/api/calls/:callId/branches/:branchId`                 | Get a branch                                                    |
| Branches        | `DELETE` | `/api/calls/:callId/branches/:branchId`                 | Delete a branch                                                 |
| Call messages   | `GET`    | `/api/calls/:callId/messages`                           | List call messages                                              |
| Call messages   | `POST`   | `/api/calls/:callId/messages`                           | Add a message to a call                                         |
| Call messages   | `GET`    | `/api/calls/:callId/messages/stream`                    | Stream call messages                                            |
| Branch messages | `GET`    | `/api/calls/:callId/branches/:branchId/messages`        | List branch messages                                            |
| Branch messages | `POST`   | `/api/calls/:callId/branches/:branchId/messages`        | Add a message to a branch                                       |
| Branch messages | `GET`    | `/api/calls/:callId/branches/:branchId/messages/stream` | Stream branch messages                                          |

### Sentiment Usecases

| Use case         | Method | API path                                          | Purpose                           |
| ---------------- | ------ | ------------------------------------------------- | --------------------------------- |
| Call sentiment   | `POST` | `/api/calls/:callId/sentiment`                    | Analyze and save call sentiment   |
| Call sentiment   | `GET`  | `/api/calls/:callId/sentiment`                    | Get saved call sentiment          |
| Branch sentiment | `POST` | `/api/calls/:callId/branches/:branchId/sentiment` | Analyze and save branch sentiment |
| Branch sentiment | `GET`  | `/api/calls/:callId/branches/:branchId/sentiment` | Get saved branch sentiment        |

### Accuracy Usecases

| Use case        | Method | API path                                         | Purpose                          |
| --------------- | ------ | ------------------------------------------------ | -------------------------------- |
| Call accuracy   | `POST` | `/api/calls/:callId/accuracy`                    | Analyze and save call accuracy   |
| Call accuracy   | `GET`  | `/api/calls/:callId/accuracy`                    | Get saved call accuracy          |
| Branch accuracy | `POST` | `/api/calls/:callId/branches/:branchId/accuracy` | Analyze and save branch accuracy |
| Branch accuracy | `GET`  | `/api/calls/:callId/branches/:branchId/accuracy` | Get saved branch accuracy        |

### Simulation Usecase

| Use case          | Method | API path                                         | Purpose                          |
| ----------------- | ------ | ------------------------------------------------ | -------------------------------- |
| Branch simulation | `POST` | `/api/calls/:callId/branches/:branchId/simulate` | Simulate the next branch message |

## Database Structure

### Calls (Firestore / in-memory)

#### Call

| Field          | Type      | Description                                    |
| -------------- | --------- | ---------------------------------------------- |
| `topic`        | string    | Short title of the call                        |
| `id`           | string    | A unique identifier for the call               |
| `customerName` | string    | Name of the customer on the call               |
| `createdAt`    | timestamp | An ISO timestamp of when the call was uploaded |

#### Message

| Field       | Type      | Description                                 |
| ----------- | --------- | ------------------------------------------- |
| `id`        | string    | A unique identifier for the message         |
| `role`      | string    | Who sent the message: 'agent' or 'customer' |
| `content`   | string    | The message content                         |
| `createdAt` | timestamp | When the message was sent                   |

#### Branch

The `Branch` entity extends the `Call` entity. Below are the additional fields.

| Field         | Type   | Description                                  |
| ------------- | ------ | -------------------------------------------- |
| `parentId`    | string | The id of the call this branch belongs to    |
| `branchIndex` | int    | Index in the call's messages where it starts |

### Sentiment

Defined in `packages/server/src/entities/sentiment`. Saved in Firestore as `sentiment/{callId}` with one field, `messageSentiments`.

| Field       | Type              | Description                                                                                                                            |
| ----------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `messageId` | string            | The id of the message this sentiment refers to                                                                                         |
| `result`    | `SentimentResult` | Either reports successful, with a score from -1 to +1, or reports unsuccessful with a reason (`empty` \| `not_a_string` \| `too_long`) |

### Documents (Chroma vector store)

Reference documents (`.txt`, `.md`, `.pdf`) are ingested by `ChromaIngestor` for retrieval (RAG). Each file in the source directory is split into chunks, embedded, and stored in a Chroma collection.

| Field       | Description                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------- |
| `id`        | `{source}::{n}`, where `source` is the file path and `n` is the chunk's index within that file |
| `document`  | The chunk's text                                                                               |
| `embedding` | Vector produced by the configured embeddings model                                             |
| `metadata`  | Loader metadata for the chunk, including `source` (the originating file path)                  |

### Accuracy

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

The analyzed transcript is a list of `TranscriptMessage`: the `role` and `content` of a `Message`.
