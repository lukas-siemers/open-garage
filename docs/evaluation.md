# Retrieval evaluation

Before adding embeddings or an LLM, we need to know whether retrieval finds the right
complaints. The eval runs labelled questions through the same code the API uses and scores the
results, so a change shows up as numbers rather than a hunch.

## Run it

```bash
dotnet run --project src/OpenGarage.Eval
```

It needs the labelled vehicles in your database: the cases are for the **2018 Honda Civic**, so
load Honda (the eval warns about labels it can't find):

```bash
dotnet run --project src/OpenGarage.Ingestion -- load-complaints --make HONDA --min-year 2018
```

Options: `--cases <file or folder>` (default `eval/`), `--out results.json` to save the numbers.

## What's in it

| File | What it is |
| --- | --- |
| `eval/honda-civic-2018.json` | Labelled cases: a questionnaire input + the complaints (ODI numbers) that should come back |
| `src/OpenGarage.Eval/Program.cs` | Runs every case with each ranking strategy and prints a table |
| `src/OpenGarage.Core/Evaluation/RetrievalMetrics.cs` | Precision@k, recall@k, reciprocal rank (unit tested) |

Each case is a realistic questionnaire state (answers, area, free text) and a hand-picked list
of relevant complaints. Labels were made by reading the candidate complaints for each problem
(147 labels, 6 problems, 7 cases). They are a judgment call; add to them as you read complaints.

## Metrics

| Metric | Question it answers |
| --- | --- |
| **Kept** | Of the relevant complaints, how many survive the filters at all (any rank)? |
| **P@10** | Of the first 10 results, how many are relevant? ("Is the first page useful?") |
| **R@50** | Of the relevant complaints, how many are in the first 50? ("Did we miss much?") |
| **MRR** | 1 / position of the first relevant result. 1.00 = the top result is relevant. |

## Results (December 2026, 596 real complaints)

| Ranking | Kept | P@10 | R@50 | MRR |
| --- | --- | --- | --- | --- |
| Newest first, free text must contain every word (v1) | 9% | 14% | 9% | 0.29 |
| Full-text relevance, coverage first (current) | 74% | 77% | 72% | 1.00 |

What the numbers taught us, in order:

1. **Exact "every word" filters throw nearly everything away.** "air conditioning blows hot air"
   matched 0 complaints, because owners write "AC" or "A/C blowing warm". Switching free text to
   "at least one word, stemmed" and ranking by relevance raised Kept from 9% to 74%.
2. **Length normalisation hurt.** Postgres can divide the score by document length. With
   `ts_rank_cd` option 1 (log length) MRR was 0.83, option 2 (length) 0.92, none 1.00: detailed
   complaints that describe the symptom repeatedly really are the better matches.
3. **Word frequency alone is fooled by common words.** Typing "air conditioning blows hot air"
   ranked an airbag complaint first ("air bag" repeats "air"). The `ac-text-only` case was added
   to catch it (MRR 0.50), and ranking now counts **concepts** first (each answer and each typed
   word is one concept; matching more of them wins) and uses `ts_rank_cd` only to break ties.
   That case went to MRR 1.00 and P@10 100%.

## What's still weak (next steps)

- **Answer filters are strict.** In `ac-blows-warm`, picking "Hot weather" keeps only 35% of the
  A/C complaints, because most never mention the weather. Making answers rank instead of filter
  (or filter only when they don't empty the list) is the obvious next experiment.
- **Words, not meaning.** "No warning light" still matches "warning light", and "AC" doesn't
  match "air conditioning". This is what embeddings (vector search) are for; hybrid search then
  combines both, and this eval decides whether it's worth it.
- **One vehicle.** Add cases for other vehicles so improvements aren't tuned to the Civic.
