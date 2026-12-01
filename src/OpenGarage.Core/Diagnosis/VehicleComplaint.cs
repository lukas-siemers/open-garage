namespace OpenGarage.Core.Diagnosis;

/// <summary>
/// One owner complaint about one vehicle, with all the components it names.
/// </summary>
/// <remarks>
/// <see cref="Complaints.Complaint"/> is one <em>row</em> of NHTSA's file, and a complaint that
/// names three components is three rows. For the questionnaire we want one item per complaint
/// (ODINO), so the rows are grouped and their components collected here.
/// </remarks>
public sealed record VehicleComplaint(
    long OdiNo,
    IReadOnlyList<string> Components,
    bool Crash,
    bool Fire,
    DateOnly? IncidentDate,
    DateOnly? ReceivedDate,
    int? Miles,
    string Description)
{
    /// <summary>Full-text relevance to the current answers (0 when nothing to rank by).</summary>
    public double Relevance { get; init; }

    /// <summary>Whether the description contains at least one of the user's own words (true when none).</summary>
    public bool TextMatch { get; init; } = true;
}
