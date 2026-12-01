using Npgsql;

namespace OpenGarage.Core.Vehicles;

/// <summary>A make or model offered in a picker, with how many complaints it has.</summary>
public sealed record NamedCount(string Name, int Complaints);

/// <summary>A model year offered in a picker, with how many complaints it has.</summary>
public sealed record YearCount(int Year, int Complaints);

/// <summary>
/// Reads the <c>vehicle</c> catalog (a materialized view over the complaints, see
/// OpenGarage.Ingestion/Schema/002_vehicles.sql) for the year → make → model pickers.
/// Each step only offers what has complaints for the choices made so far.
/// </summary>
/// <remarks>Makes and models are ordered by complaint count, so common ones come first.</remarks>
public sealed class VehicleCatalog(NpgsqlDataSource dataSource)
{
    private const string YearsSql = """
        SELECT model_year, sum(complaints)::int AS complaints
        FROM vehicle
        GROUP BY model_year
        ORDER BY model_year DESC
        """;

    private const string MakesSql = """
        SELECT make, sum(complaints)::int AS complaints
        FROM vehicle
        WHERE model_year = @year
        GROUP BY make
        ORDER BY complaints DESC, make
        """;

    private const string ModelsSql = """
        SELECT model, complaints
        FROM vehicle
        WHERE model_year = @year AND make = @make
        ORDER BY complaints DESC, model
        """;

    public async Task<IReadOnlyList<YearCount>> GetYearsAsync(CancellationToken ct)
    {
        await using var cmd = dataSource.CreateCommand(YearsSql);

        var years = new List<YearCount>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            years.Add(new YearCount(reader.GetInt32(0), reader.GetInt32(1)));
        }

        return years;
    }

    public async Task<IReadOnlyList<NamedCount>> GetMakesAsync(int year, CancellationToken ct)
    {
        await using var cmd = dataSource.CreateCommand(MakesSql);
        cmd.Parameters.AddWithValue("year", year);
        return await ReadNamedCountsAsync(cmd, ct);
    }

    public async Task<IReadOnlyList<NamedCount>> GetModelsAsync(int year, string make, CancellationToken ct)
    {
        await using var cmd = dataSource.CreateCommand(ModelsSql);
        cmd.Parameters.AddWithValue("year", year);
        cmd.Parameters.AddWithValue("make", make.Trim().ToUpperInvariant()); // NHTSA stores upper case
        return await ReadNamedCountsAsync(cmd, ct);
    }

    private static async Task<IReadOnlyList<NamedCount>> ReadNamedCountsAsync(NpgsqlCommand cmd, CancellationToken ct)
    {
        var items = new List<NamedCount>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            items.Add(new NamedCount(reader.GetString(0), reader.GetInt32(1)));
        }

        return items;
    }
}
