using Npgsql;
using NpgsqlTypes;
using OpenGarage.Core.Complaints;

namespace OpenGarage.Ingestion;

public sealed record LoadResult(long Written, long Filtered, long Malformed, long Vehicles);

/// <summary>
/// Loads NHTSA complaint records into Postgres. Rows are streamed with COPY into a
/// temporary staging table, then upserted into <c>complaint</c> by CMPLID, so re-running
/// a load updates existing records instead of duplicating them.
/// </summary>
public static class ComplaintLoader
{
    private static readonly string[] Columns =
    [
        "cmplid", "odino", "mfr_name", "make", "model", "model_year", "crash", "fire",
        "incident_date", "injured", "deaths", "component", "state", "received_date",
        "miles", "occurrences", "description",
    ];

    /// <param name="makes">Keep only these makes (case-insensitive). Empty means all makes.</param>
    /// <param name="minYear">Keep only model years at or after this year. Null means all years.</param>
    public static async Task<LoadResult> LoadAsync(
        string connectionString,
        string filePath,
        IReadOnlyCollection<string> makes,
        int? minYear,
        CancellationToken ct)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await ApplySchemaAsync(conn, ct);

        var makeFilter = makes.Count == 0 ? null : new HashSet<string>(makes, StringComparer.OrdinalIgnoreCase);
        var columnList = string.Join(", ", Columns);
        var updateList = string.Join(", ", Columns.Where(c => c != "cmplid").Select(c => $"{c} = EXCLUDED.{c}"));

        long written = 0, filtered = 0, malformed = 0;

        await using var tx = await conn.BeginTransactionAsync(ct);

        await using (var stage = new NpgsqlCommand(
            "CREATE TEMP TABLE complaint_stage (LIKE complaint INCLUDING DEFAULTS) ON COMMIT DROP", conn, tx))
        {
            await stage.ExecuteNonQueryAsync(ct);
        }

        await using (var importer = await conn.BeginBinaryImportAsync(
            $"COPY complaint_stage ({columnList}) FROM STDIN (FORMAT BINARY)", ct))
        {
            foreach (var line in File.ReadLines(filePath))
            {
                ct.ThrowIfCancellationRequested();

                var complaint = ComplaintParser.Parse(line);
                if (complaint is null)
                {
                    malformed++;
                    continue;
                }

                if (makeFilter is not null && (complaint.Make is null || !makeFilter.Contains(complaint.Make)))
                {
                    filtered++;
                    continue;
                }

                if (minYear is { } year && (complaint.ModelYear is null || complaint.ModelYear < year))
                {
                    filtered++;
                    continue;
                }

                await importer.StartRowAsync(ct);
                await WriteComplaintAsync(importer, complaint, ct);
                written++;
            }

            await importer.CompleteAsync(ct);
        }

        await using (var upsert = new NpgsqlCommand(
            $"""
            INSERT INTO complaint ({columnList})
            SELECT DISTINCT ON (cmplid) {columnList} FROM complaint_stage ORDER BY cmplid
            ON CONFLICT (cmplid) DO UPDATE SET {updateList}, loaded_at = now()
            """,
            conn,
            tx))
        {
            await upsert.ExecuteNonQueryAsync(ct);
        }

        await tx.CommitAsync(ct);

        // Keep the make / model / year catalog in step with the complaints just loaded.
        var vehicles = await RefreshVehiclesAsync(conn, ct);

        return new LoadResult(written, filtered, malformed, vehicles);
    }

    // Schema files run in order; each is idempotent (CREATE ... IF NOT EXISTS).
    private static readonly string[] SchemaFiles = ["001_complaints.sql", "002_vehicles.sql", "003_search.sql"];

    private static async Task ApplySchemaAsync(NpgsqlConnection conn, CancellationToken ct)
    {
        foreach (var name in SchemaFiles)
        {
            await using var stream = typeof(ComplaintLoader).Assembly.GetManifestResourceStream(name)
                ?? throw new InvalidOperationException($"Embedded schema {name} is missing.");
            using var reader = new StreamReader(stream);
            var sql = await reader.ReadToEndAsync(ct);

            await using var cmd = new NpgsqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>
    /// Creates the schema if needed and rebuilds the <c>vehicle</c> catalog from the complaints
    /// already in the database. Returns the number of vehicles (make + model + year) in it.
    /// </summary>
    public static async Task<long> BuildVehiclesAsync(string connectionString, CancellationToken ct)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        await conn.OpenAsync(ct);
        await ApplySchemaAsync(conn, ct);
        return await RefreshVehiclesAsync(conn, ct);
    }

    private static async Task<long> RefreshVehiclesAsync(NpgsqlConnection conn, CancellationToken ct)
    {
        await using (var refresh = new NpgsqlCommand("REFRESH MATERIALIZED VIEW vehicle", conn))
        {
            await refresh.ExecuteNonQueryAsync(ct);
        }

        await using var count = new NpgsqlCommand("SELECT count(*) FROM vehicle", conn);
        return (long)(await count.ExecuteScalarAsync(ct))!;
    }

    // Must match the order of Columns.
    private static async Task WriteComplaintAsync(NpgsqlBinaryImporter w, Complaint c, CancellationToken ct)
    {
        await w.WriteAsync(c.CmplId, NpgsqlDbType.Bigint, ct);
        await WriteValueAsync(w, c.OdiNo, NpgsqlDbType.Bigint, ct);
        await WriteTextAsync(w, c.Manufacturer, ct);
        await WriteTextAsync(w, c.Make, ct);
        await WriteTextAsync(w, c.Model, ct);
        await WriteValueAsync(w, c.ModelYear, NpgsqlDbType.Integer, ct);
        await WriteValueAsync(w, c.Crash, NpgsqlDbType.Boolean, ct);
        await WriteValueAsync(w, c.Fire, NpgsqlDbType.Boolean, ct);
        await WriteValueAsync(w, c.IncidentDate, NpgsqlDbType.Date, ct);
        await WriteValueAsync(w, c.Injured, NpgsqlDbType.Integer, ct);
        await WriteValueAsync(w, c.Deaths, NpgsqlDbType.Integer, ct);
        await WriteTextAsync(w, c.Component, ct);
        await WriteTextAsync(w, c.State, ct);
        await WriteValueAsync(w, c.ReceivedDate, NpgsqlDbType.Date, ct);
        await WriteValueAsync(w, c.Miles, NpgsqlDbType.Integer, ct);
        await WriteValueAsync(w, c.Occurrences, NpgsqlDbType.Integer, ct);
        await WriteTextAsync(w, c.Description, ct);
    }

    private static async Task WriteValueAsync<T>(NpgsqlBinaryImporter w, T? value, NpgsqlDbType type, CancellationToken ct)
        where T : struct
    {
        if (value is { } v)
        {
            await w.WriteAsync(v, type, ct);
        }
        else
        {
            await w.WriteNullAsync(ct);
        }
    }

    private static async Task WriteTextAsync(NpgsqlBinaryImporter w, string? value, CancellationToken ct)
    {
        if (value is null)
        {
            await w.WriteNullAsync(ct);
        }
        else
        {
            await w.WriteAsync(value, NpgsqlDbType.Text, ct);
        }
    }
}
