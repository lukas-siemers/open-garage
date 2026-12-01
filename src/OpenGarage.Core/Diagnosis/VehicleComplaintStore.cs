using Npgsql;

namespace OpenGarage.Core.Diagnosis;

/// <summary>Loads all complaints for one vehicle, one item per complaint, newest first.</summary>
/// <remarks>
/// A single vehicle has at most a few thousand complaints, so they are loaded whole and filtered
/// in memory by <see cref="Diagnoser"/>. Fine for a first version; full-text and vector search in
/// Postgres can take over filtering too once vehicles get larger.
/// </remarks>
public sealed class VehicleComplaintStore(NpgsqlDataSource dataSource)
{
    // Rows of the same complaint (ODINO) share its description, dates and flags; only the
    // component differs. GROUP BY folds them into one row with an array of components.
    //
    // Ranking (see 003_search.sql and SearchQuery), scored as concepts + score:
    //  - concepts: how many of the answers and user words the description matches (whole number).
    //    Stop words ("the") become empty queries and don't count.
    //  - score: ts_rank_cd, how often and how close together the words appear, squashed into 0..1
    //    (option 32) so it only breaks ties between complaints that match the same concepts.
    //    The eval (docs/evaluation.md) preferred no length normalisation: dividing by log(length)
    //    (option 1) or length (option 2) scored worse. Detailed complaints that describe the
    //    symptom more than once really are better matches.
    //  - search @@ text_q is true when the description contains at least one of the user's words.
    //  - An empty query (no answers, or only stop words like "the") is NULL: no ranking, no filter.
    private const string Sql = """
        WITH q AS (
            SELECT
                nullif(websearch_to_tsquery('english', @rank), ''::tsquery) AS rank_q,
                nullif(websearch_to_tsquery('english', @text), ''::tsquery) AS text_q
        )
        SELECT
            c.odino,
            coalesce(array_agg(DISTINCT c.component) FILTER (WHERE c.component IS NOT NULL), '{}') AS components,
            coalesce(bool_or(c.crash), false)                    AS crash,
            coalesce(bool_or(c.fire), false)                     AS fire,
            max(c.incident_date)                                 AS incident_date,
            max(c.received_date)                                 AS received_date,
            max(c.miles)                                         AS miles,
            coalesce(max(c.description), '')                     AS description,
            max((SELECT count(*) FROM unnest(@concepts::text[]) AS k(query)
                 WHERE c.search @@ websearch_to_tsquery('english', k.query)))
              + coalesce(max(ts_rank_cd(c.search, q.rank_q, 32)), 0) AS relevance,
            coalesce(bool_or(c.search @@ q.text_q), true)        AS text_match
        FROM complaint c CROSS JOIN q
        WHERE c.make = @make AND c.model = @model AND c.model_year = @year AND c.odino IS NOT NULL
        GROUP BY c.odino
        ORDER BY max(c.received_date) DESC NULLS LAST, c.odino DESC
        """;

    public async Task<IReadOnlyList<VehicleComplaint>> LoadAsync(
        int year, string make, string model, SearchQuery search, CancellationToken ct)
    {
        ArgumentNullException.ThrowIfNull(make);
        ArgumentNullException.ThrowIfNull(model);
        ArgumentNullException.ThrowIfNull(search);

        await using var cmd = dataSource.CreateCommand(Sql);
        cmd.Parameters.AddWithValue("year", year);
        cmd.Parameters.AddWithValue("make", make.Trim().ToUpperInvariant());
        cmd.Parameters.AddWithValue("model", model.Trim().ToUpperInvariant());
        cmd.Parameters.AddWithValue("rank", search.Rank);
        cmd.Parameters.AddWithValue("text", search.Text);
        cmd.Parameters.AddWithValue("concepts", search.Concepts.ToArray());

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
                Description: reader.GetString(7))
            {
                Relevance = reader.GetDouble(8),
                TextMatch = reader.GetBoolean(9),
            });
        }

        return complaints;
    }
}
