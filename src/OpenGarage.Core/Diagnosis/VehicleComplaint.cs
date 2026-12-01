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
    string Description);
