// Retrieval eval: runs labelled questions through the questionnaire's retrieval (the same code the
// API uses) and scores the results, once per ranking strategy, so changes can be compared in numbers.
//
//   dotnet run --project src/OpenGarage.Eval                       # every eval/*.json file
//   dotnet run --project src/OpenGarage.Eval -- --cases eval/honda-civic-2018.json --out eval/results.json
//
// Needs the labelled vehicles loaded in the database (see docs/evaluation.md).
// Connection: OPENGARAGE_CONNECTION, or the local docker-compose database by default.

using System.Globalization;
using System.Text.Json;
using Npgsql;
using OpenGarage.Core.Diagnosis;
using OpenGarage.Core.Evaluation;

const string DefaultConnection = "Host=localhost;Port=5432;Database=opengarage;Username=opengarage;Password=opengarage";
var connection = Environment.GetEnvironmentVariable("OPENGARAGE_CONNECTION") ?? DefaultConnection;
var casesPath = ArgValue(args, "--cases") ?? "eval";
var outPath = ArgValue(args, "--out");

var files = Directory.Exists(casesPath)
    ? Directory.GetFiles(casesPath, "*.json").Where(f => !f.EndsWith("results.json", StringComparison.Ordinal)).Order().ToArray()
    : [casesPath];
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true };
var cases = files
    .SelectMany(f => JsonSerializer.Deserialize<EvalFile>(File.ReadAllText(f), json)?.Cases ?? [])
    .ToList();
if (cases.Count == 0)
{
    Console.Error.WriteLine($"No eval cases found in {casesPath}.");
    return 1;
}

await using var dataSource = NpgsqlDataSource.Create(connection);
var store = new VehicleComplaintStore(dataSource);
var strategies = new[] { Ranking.Newest, Ranking.Relevance };
var rows = new List<Row>();

foreach (var c in cases)
{
    var request = new DiagnosisRequest(c.Area, c.Answers, c.Text, Take: int.MaxValue);
    var complaints = await store.LoadAsync(c.Year, c.Make, c.Model, SearchQuery.From(c.Answers, c.Text), CancellationToken.None);

    // Labels that aren't in this database (a different data slice) can't be found; leave them out.
    var present = complaints.Select(x => x.OdiNo).ToHashSet();
    var relevant = c.Relevant.Where(present.Contains).ToHashSet();
    if (relevant.Count < c.Relevant.Count)
    {
        Console.WriteLine($"! {c.Id}: {c.Relevant.Count - relevant.Count} of {c.Relevant.Count} labelled complaints are not in the database.");
    }

    if (relevant.Count == 0)
    {
        continue;
    }

    foreach (var strategy in strategies)
    {
        var result = Diagnoser.Evaluate(complaints, request with { Ranking = strategy });
        var ranked = result.Complaints.Select(x => x.OdiNo).ToList();
        rows.Add(new Row(
            c.Id,
            strategy.ToString(),
            result.Matching,
            relevant.Count,
            Kept: ranked.Count(relevant.Contains) / (double)relevant.Count,
            P10: RetrievalMetrics.PrecisionAt(ranked, relevant, 10),
            R50: RetrievalMetrics.RecallAt(ranked, relevant, 50),
            Mrr: RetrievalMetrics.ReciprocalRank(ranked, relevant)));
    }
}

if (rows.Count == 0)
{
    Console.Error.WriteLine("None of the labelled complaints are in the database. Load the vehicles listed in the eval files first.");
    return 1;
}

Print(rows);
if (outPath is not null)
{
    File.WriteAllText(outPath, JsonSerializer.Serialize(new { runAt = DateTimeOffset.UtcNow, rows }, json));
    Console.WriteLine($"Results written to {outPath}");
}

return 0;

static void Print(List<Row> rows)
{
    Console.WriteLine();
    Console.WriteLine($"{"Case",-24} {"Ranking",-10} {"Matching",8} {"Relevant",8} {"Kept",6} {"P@10",6} {"R@50",6} {"MRR",6}");
    Console.WriteLine(new string('-', 80));
    foreach (var r in rows)
    {
        Console.WriteLine($"{r.Case,-24} {r.Ranking,-10} {r.Matching,8} {r.Relevant,8} {Pct(r.Kept),6} {Pct(r.P10),6} {Pct(r.R50),6} {r.Mrr,6:0.00}");
    }

    Console.WriteLine(new string('-', 80));
    foreach (var group in rows.GroupBy(r => r.Ranking))
    {
        Console.WriteLine(
            $"{"AVERAGE",-24} {group.Key,-10} {"",8} {"",8} {Pct(group.Average(r => r.Kept)),6} {Pct(group.Average(r => r.P10)),6} " +
            $"{Pct(group.Average(r => r.R50)),6} {group.Average(r => r.Mrr),6:0.00}");
    }

    Console.WriteLine();
    Console.WriteLine("Kept: share of relevant complaints that survive the filters (at any rank).");
    Console.WriteLine("P@10: share of the first 10 results that are relevant.   R@50: share of relevant ones in the first 50.");
    Console.WriteLine("MRR: 1 / position of the first relevant result (1.00 = it's first).");
}

static string Pct(double value) => value.ToString("P0", CultureInfo.InvariantCulture).Replace(" ", "", StringComparison.Ordinal);

static string? ArgValue(string[] args, string name)
{
    var i = Array.IndexOf(args, name);
    return i >= 0 && i < args.Length - 1 ? args[i + 1] : null;
}

/// <summary>One eval file: a list of labelled questions.</summary>
internal sealed record EvalFile(string? Description, List<EvalCase> Cases);

/// <summary>A questionnaire input and the complaints (ODI numbers) a good answer should return.</summary>
internal sealed record EvalCase(
    string Id,
    string Question,
    int Year,
    string Make,
    string Model,
    string? Area,
    List<string> Answers,
    string? Text,
    List<long> Relevant,
    string? Notes);

internal sealed record Row(
    string Case, string Ranking, int Matching, int Relevant, double Kept, double P10, double R50, double Mrr);
