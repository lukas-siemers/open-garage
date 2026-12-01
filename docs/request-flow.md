# Request flow: "top reported problems"

The first feature that goes all the way around: browser → API → Postgres → back.
Follow one click through the code, in order.

```mermaid
sequenceDiagram
    participant UI as TopProblems component
    participant S as VehicleService
    participant P as Dev proxy / Caddy
    participant E as VehicleEndpoints
    participant Q as ComplaintQueries
    participant DB as Postgres

    UI->>S: getTopProblems({make, model, year})
    S->>P: GET /api/vehicles/top-problems?make=…&model=…&year=…
    P->>E: forward to the .NET API
    E->>E: validate input (400 if invalid)
    E->>Q: GetTopProblemsAsync(...)
    Q->>DB: SQL: count(DISTINCT odino) GROUP BY component
    DB-->>Q: rows
    Q-->>E: VehicleProblems record
    E-->>UI: 200 JSON (or 503 problem details)
    UI->>UI: set result signal → template re-renders
```

| Step | File | What happens |
| --- | --- | --- |
| 1 | `web/src/app/vehicles/top-problems/top-problems.ts` | Form submit calls `search()`, which sets the `loading` signal |
| 2 | `web/src/app/vehicles/vehicle.service.ts` | Builds the HTTP GET with query parameters |
| 3 | `web/proxy.conf.json` (dev) / `web/Caddyfile` (prod) | Forwards `/api/*` to the API |
| 4 | `src/OpenGarage.Api/Program.cs` | Registers `NpgsqlDataSource` + `ComplaintQueries`, maps the endpoint |
| 5 | `src/OpenGarage.Api/Endpoints/VehicleEndpoints.cs` | Validates input, calls the query, maps DB errors to clear 503s |
| 6 | `src/OpenGarage.Core/Complaints/ComplaintQueries.cs` | Runs the SQL against the `complaint` table |
| 7 | `src/OpenGarage.Core/Complaints/VehicleProblems.cs` | Response DTOs (C#) |
| 8 | `web/src/app/vehicles/vehicle-problems.model.ts` | The same DTOs in TypeScript (camelCase) |
| 9 | `web/src/app/vehicles/top-problems/top-problems.html` | Renders the ranked list |

## Picking the vehicle: year → make → model

Before the search above runs, three small requests fill the dropdowns, each depending on the
choice before it:

```
GET /api/vehicles/years                          → [{ "year": 2018, "complaints": 174 }, …]
GET /api/vehicles/makes?year=2018                → [{ "name": "HONDA", "complaints": 78 }, …]
GET /api/vehicles/models?year=2018&make=HONDA    → [{ "name": "CIVIC", "complaints": 41 }, …]
```

| File | What it does |
| --- | --- |
| `src/OpenGarage.Ingestion/Schema/002_vehicles.sql` | The `vehicle` catalog: a materialized view (a stored query result) of every make/model/year with complaints |
| `src/OpenGarage.Ingestion/ComplaintLoader.cs` | Rebuilds the catalog after each load (`REFRESH MATERIALIZED VIEW vehicle`) |
| `src/OpenGarage.Core/Vehicles/VehicleCatalog.cs` | The three picker queries |
| `web/src/app/shared/search-select/` | Reusable searchable dropdown (type to filter, arrow keys + Enter) that works with Angular forms |
| `web/src/app/vehicles/top-problems/top-problems.ts` | Loads the next list when a choice changes; picking the model starts the search |

The catalog is built from the complaints, so the dropdowns only offer vehicles that have data,
spelled exactly as in the complaint table. If you loaded complaints before the catalog existed,
build it once:

```bash
dotnet run --project src/OpenGarage.Ingestion -- build-vehicles
```

## The questionnaire: narrowing down complaints

Picking the vehicle routes to `/diagnose/:year/:make/:model`, a step-by-step questionnaire:
area → when → signs → context → describe → results, one question per screen. The step and the
answers live in the URL (`?step=notice&area=STEERING&answer=when.turning&q=clicking`), so
reload and shared links keep them; moving between steps adds a history entry, so the browser's
Back goes back one question. The live count updates with every answer, and the list of
complaints appears on the results step. Each click changes the URL, which triggers one call:

```
GET /api/vehicles/diagnose?year=2018&make=HONDA&model=CIVIC&area=STEERING&answer=when.turning&take=20
```

| Step | File | What happens |
| --- | --- | --- |
| 1 | `web/src/app/app.routes.ts` | `/` is the vehicle picker, `/diagnose/…` the questionnaire |
| 2 | `web/src/app/diagnosis/diagnose-page/diagnose-page.ts` | URL → inputs → `request` signal → API call (older calls cancelled) |
| 3 | `src/OpenGarage.Api/Endpoints/DiagnosisEndpoints.cs` | Validates, then loads and evaluates |
| 4 | `src/OpenGarage.Core/Diagnosis/VehicleComplaintStore.cs` | SQL: the vehicle's complaints, one row per complaint (ODINO) |
| 5 | `src/OpenGarage.Core/Diagnosis/Questionnaire.cs` | The questions and the keywords behind each answer |
| 6 | `src/OpenGarage.Core/Diagnosis/SearchQuery.cs` | Turns answers and typed words into Postgres full-text queries |
| 7 | `src/OpenGarage.Core/Diagnosis/Diagnoser.cs` | Applies the answers, counts what each other answer would leave, orders by relevance, picks words to highlight |

Results are ranked by relevance: complaints matching more of your answers and words come first
(Postgres full-text search, see `src/OpenGarage.Ingestion/Schema/003_search.sql`). How well that
works is measured, not guessed: see [evaluation.md](evaluation.md).

`Diagnoser` is plain C# with no database, so it is unit tested
(`tests/OpenGarage.Core.Tests/DiagnoserTests.cs`). It is also the piece the retrieval roadmap
keeps improving: keyword search can't tell "warning light came on" from "no warning light";
embeddings come next.

## DTOs: which record is for what

- `Complaint` (`Core/Complaints/Complaint.cs`): **one row** of the NHTSA file. Used by ingestion
  to write to the database, and the right shape for anything that returns individual complaints.
- `VehicleProblems` / `ProblemArea`: an **aggregate** (counts per component). It's a different
  shape from a single complaint, so it gets its own record instead of reusing `Complaint`.
- `VehicleComplaint` (`Core/Diagnosis`): one complaint with **all** its components. NHTSA stores
  a complaint naming three components as three rows; the questionnaire groups them by ODINO.

When the API and web disagree, the TypeScript interface is the one to fix: the C# record is the
source of truth.

## Checking each layer by hand

Start everything (three terminals):

```bash
docker compose up -d
dotnet run --project src/OpenGarage.Api
cd web && npm start
```

**1. Is there data?** Open a SQL shell in the database container:

```bash
docker exec -it open-garage-db psql -U opengarage -d opengarage
```

```sql
SELECT count(*) FROM complaint;                                   -- anything loaded?
SELECT make, model, model_year, count(DISTINCT odino) AS complaints
FROM complaint GROUP BY 1, 2, 3 ORDER BY complaints DESC LIMIT 20; -- which vehicles to try
SELECT * FROM complaint WHERE make = 'HONDA' AND model = 'CIVIC' AND model_year = 2018 LIMIT 5;
```

If the table is missing or empty, load some data (a small slice is enough):

```bash
dotnet run --project src/OpenGarage.Ingestion -- download-complaints
dotnet run --project src/OpenGarage.Ingestion -- load-complaints --make HONDA --make FORD --min-year 2015
```

**2. Does the API answer?** Skip the browser and call it directly:

```bash
curl "http://localhost:5064/api/vehicles/top-problems?make=honda&model=civic&year=2018"
```

Or open `src/OpenGarage.Api/OpenGarage.Api.http` in VS Code / Rider and click "Send request".
The OpenAPI description of every endpoint is at http://localhost:5064/openapi/v1.json.

**3. Does the browser get it?** In the app, open DevTools → Network, filter on `top-problems`,
and inspect the response. The "Request details" line under the results shows the same URL,
status and timing.

**4. Debug.** Put a breakpoint in `VehicleEndpoints.GetTopProblemsAsync` (API) or in
`TopProblems.search()` (DevTools → Sources) and step through.

## Errors you may see

| Status | Meaning | Fix |
| --- | --- | --- |
| 400 | Missing make/model, or year out of range | Check the inputs |
| 503 "No complaint data loaded yet" | The `complaint` table or `vehicle` catalog doesn't exist | Run `load-complaints`, or `build-vehicles` if complaints are already loaded |
| 503 "Database unavailable" | API can't connect to Postgres | `docker compose up -d` |
| "Cannot reach the API" (in the UI) | API isn't running | `dotnet run --project src/OpenGarage.Api` |
| 200 with 0 complaints | Vehicle not in the loaded data | Use the dropdowns, which only list vehicles with data |
| Dropdowns empty after loading more data | Catalog is out of date | `build-vehicles` (`load-complaints` does this automatically) |
