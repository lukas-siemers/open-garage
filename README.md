# Open Garage

[![CI](https://github.com/lukas-siemers/open-garage/actions/workflows/ci.yml/badge.svg)](https://github.com/lukas-siemers/open-garage/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Investigate car problems with public safety data and retrieval-augmented generation (RAG).**

Pick your vehicle, describe the symptom, answer a few follow-up questions, and Open Garage
finds matching owner complaints, recalls and manufacturer service bulletins, then explains the
likely causes **with citations to the source records**.

> 🚧 Early development. See the [roadmap](#roadmap).

Live (soon): **https://open-garage.lukassiemers.com**

## How it works

```mermaid
flowchart LR
    subgraph Ingestion
        N[NHTSA flat files<br/>complaints · recalls · bulletins] --> P[Parse & normalize]
        P --> C[Chunk]
        C --> E[Embed]
    end
    E --> DB[(Postgres<br/>pgvector + full-text)]
    P --> DB

    U[User: vehicle + symptom] --> W[Angular web app]
    W --> A[.NET API]
    A -->|hybrid search<br/>vector + keyword + vehicle filters| DB
    DB --> R[Rank & select evidence]
    R --> L[LLM: answer with citations]
    L --> W
```

| Layer        | Tech                                                         |
| ------------ | ------------------------------------------------------------ |
| Web          | Angular                                                      |
| API          | ASP.NET Core (.NET 10), `Microsoft.Extensions.AI` interfaces |
| Data         | PostgreSQL + pgvector (vectors, full-text and filters in one DB) |
| Models       | Provider-agnostic: Ollama locally, cloud model TBD           |
| Hosting      | Docker Compose behind a Cloudflare Tunnel                    |

The retrieval pipeline (chunking, hybrid search, rank fusion, prompt assembly) is written by
hand rather than with a RAG framework, so every step can be inspected and measured.

## Data

All data comes from the U.S. National Highway Traffic Safety Administration (NHTSA) and is in
the public domain. See [docs/data-sources.md](docs/data-sources.md).

Open Garage is a research tool, not a mechanic. Always confirm a diagnosis with a qualified
technician, and check [nhtsa.gov/recalls](https://www.nhtsa.gov/recalls) for open recalls.

## Getting started

**macOS:** run the setup script once. It installs anything missing (Homebrew, .NET 10 SDK,
Node 22, Docker) and restores dependencies:

```bash
./scripts/setup-mac.sh
```

**Other platforms:** install the [.NET 10 SDK](https://dotnet.microsoft.com/download),
[Node.js 22.12+](https://nodejs.org) and [Docker](https://www.docker.com/), then
`cp .env.example .env`.

Run it:

```bash
docker compose up -d                        # Postgres + pgvector on :5432
dotnet run --project src/OpenGarage.Api     # API on http://localhost:5064
cd web && npm start                         # web on http://localhost:4200 (proxies /api)
```

Health check: `curl http://localhost:5064/api/health`

To follow one request from the browser to the database and back, and to check each layer
by hand, see [docs/request-flow.md](docs/request-flow.md).

## Repository layout

```
src/
  OpenGarage.Api/         ASP.NET Core API (all routes under /api)
  OpenGarage.Core/        Domain model, retrieval & generation logic
  OpenGarage.Ingestion/   CLI that loads NHTSA data into Postgres
tests/
  OpenGarage.Core.Tests/  Unit tests
web/                      Angular app (+ Caddyfile/Dockerfile for production)
db/init/                  SQL run when the database is first created
deploy/                   Production compose stack + hosting runbook
docs/                     Design notes and data documentation
scripts/                  Dev setup helpers
```

## Roadmap

- [ ] **Ingestion:** load NHTSA complaints, recalls and service bulletins; normalize vehicles and components
- [x] **Guided flow:** vehicle picker and symptom questions; "top reported problems" via plain SQL
- [x] **Eval set:** realistic symptom questions with expected source records ([docs/evaluation.md](docs/evaluation.md))
- [x] **Keyword baseline:** Postgres full-text search, scored against the eval set
- [ ] **Vector search:** embeddings + pgvector, then hybrid search with rank fusion
- [ ] **Generation:** cited answers from retrieved evidence; pick the model
- [ ] **Metrics dashboard:** retrieval quality, latency and cost per query
- [ ] **Deploy** to open-garage.lukassiemers.com

## License

[MIT](LICENSE) © Lukas Siemers
