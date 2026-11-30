using Npgsql;

namespace OpenGarage.Core.Complaints;

/// <summary>
/// Read-only queries over the <c>complaint</c> table (filled by OpenGarage.Ingestion).
/// </summary>
/// <remarks>
/// In NHTSA's file, one complaint (ODINO) that names several components appears as one row
/// per component, each with its own CMPLID. So "number of complaints" means
/// <c>count(DISTINCT odino)</c>, not <c>count(*)</c>.
/// </remarks>
public sealed class ComplaintQueries(NpgsqlDataSource dataSource)
{
    // NHTSA stores make and model in upper case, so the inputs are upper-cased in C#.
    // Comparing the columns directly (no upper() in SQL) lets Postgres use complaint_vehicle_idx.
    private const string TotalSql = """
        SELECT count(DISTINCT odino)::int
        FROM complaint
        WHERE make = @make AND model = @model AND model_year = @year
        """;

    private const string TopProblemsSql = """
        SELECT
            coalesce(component, 'UNKNOWN OR OTHER')            AS component,
            count(DISTINCT odino)::int                         AS complaints,
            count(DISTINCT odino) FILTER (WHERE crash)::int    AS crashes,
            count(DISTINCT odino) FILTER (WHERE fire)::int     AS fires
        FROM complaint
        WHERE make = @make AND model = @model AND model_year = @year
        GROUP BY 1
        ORDER BY complaints DESC, component
        LIMIT @limit
        """;

    public async Task<VehicleProblems> GetTopProblemsAsync(
        string make,
        string model,
        int year,
        int limit,
        CancellationToken ct)
    {
        make = make.Trim().ToUpperInvariant();
        model = model.Trim().ToUpperInvariant();

        await using var conn = await dataSource.OpenConnectionAsync(ct);

        int total;
        await using (var cmd = new NpgsqlCommand(TotalSql, conn))
        {
            AddVehicleParameters(cmd, make, model, year);
            total = (int)(await cmd.ExecuteScalarAsync(ct))!;
        }

        var problems = new List<ProblemArea>();
        await using (var cmd = new NpgsqlCommand(TopProblemsSql, conn))
        {
            AddVehicleParameters(cmd, make, model, year);
            cmd.Parameters.AddWithValue("limit", limit);

            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                problems.Add(new ProblemArea(
                    Component: reader.GetString(0),
                    Complaints: reader.GetInt32(1),
                    Crashes: reader.GetInt32(2),
                    Fires: reader.GetInt32(3)));
            }
        }

        return new VehicleProblems(make, model, year, total, problems);
    }

    private static void AddVehicleParameters(NpgsqlCommand cmd, string make, string model, int year)
    {
        cmd.Parameters.AddWithValue("make", make);
        cmd.Parameters.AddWithValue("model", model);
        cmd.Parameters.AddWithValue("year", year);
    }
}
