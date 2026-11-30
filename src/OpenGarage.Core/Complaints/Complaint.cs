namespace OpenGarage.Core.Complaints;

/// <summary>
/// One owner-reported defect complaint from NHTSA's complaints file (FLAT_CMPL).
/// Field meanings: see docs/data-sources.md and the CMPL.txt data dictionary.
/// </summary>
public sealed record Complaint(
    long CmplId,
    long? OdiNo,
    string? Manufacturer,
    string? Make,
    string? Model,
    int? ModelYear,
    bool? Crash,
    bool? Fire,
    DateOnly? IncidentDate,
    int? Injured,
    int? Deaths,
    string? Component,
    string? State,
    DateOnly? ReceivedDate,
    int? Miles,
    int? Occurrences,
    string? Description);
