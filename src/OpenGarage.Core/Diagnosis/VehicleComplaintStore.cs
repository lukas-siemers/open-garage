using Npgsql;

namespace OpenGarage.Core.Diagnosis;

/// <summary>Loads all complaints for one vehicle, one item per complaint, newest first.</summary>
/// <remarks>
/// A single vehicle has at most a few thousand complaints, so they are loaded whole and filtered
/// in memory by <see cref="Diagnoser"/>. Fine for a first version; full-text and vector search in
/// Postgres replace this once the questionnaire needs ranking rather than filtering.
/// </remarks>
public sealed class VehicleComplaintStore(NpgsqlDataSource dataSource)
{
    // Rows of the same complaint (ODINO) share its description, dates and flags; only the
    // component differs. GROUP BY folds them into one row with an array of components.
    private const string Sql = """
        SELECT
            odino,
            coalesce(array_agg(DISTINCT component) FILTER (WHERE component IS NOT NULL), '{}') AS components,
            coalesce(bool_or(crash), false)  AS crash,
            coalesce(bool_or(fire), false)   AS fire,
            max(incident_date)               AS incident_date,
            max(received_date)               AS received_date,
            max(miles)                       AS miles,
            coalesce(max(description), '')   AS description
        FROM complaint
        WHERE make = @make AND model = @model AND model_year = @year AND odino IS NOT NULL
        GROUP BY odino
        ORDER BY max(received_date) DESC NULLS LAST, odino DESC
        """;

    public async Task<IReadOnlyList<VehicleComplaint>> LoadAsync(int year, string make, string model, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(make);
        ArgumentNullException.ThrowIfNull(model);

        await using var cmd = dataSource.CreateCommand(Sql);
        cmd.Parameters.AddWithValue("year", year);
        cmd.Parameters.AddWithValue("make", make.Trim().ToUpperInvariant());
        cmd.Parameters.AddWithValue("model", model.Trim().ToUpperInvariant());

        var complaints = new List<VehicleComplaint>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            complaints.Add(new VehicleComplaint(
                OdiNo: reader.GetInt64(0),
                Components: reader.GetFieldValue<string[]>(1),
                Crash: reader.GetBoolean(2),
                Fire: reader.GetBoolean(3),
                IncidentDate: reader.IsDBNull(4) ? null : reader.GetFieldValue<DateOnly>(4),
                ReceivedDate: reader.IsDBNull(5) ? null : reader.GetFieldValue<DateOnly>(5),
                Miles: reader.IsDBNull(6) ? null : reader.GetInt32(6),
                Description: reader.GetString(7)));
        }

        return complaints;
    }
}
