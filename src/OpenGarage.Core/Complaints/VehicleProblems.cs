namespace OpenGarage.Core.Complaints;

/// <summary>The most-reported problem areas for one vehicle (make + model + model year).</summary>
/// <param name="TotalComplaints">Distinct complaints filed for this vehicle, across all components.</param>
/// <param name="Problems">Components ordered by number of complaints, highest first.</param>
public sealed record VehicleProblems(
    string Make,
    string Model,
    int Year,
    int TotalComplaints,
    IReadOnlyList<ProblemArea> Problems);

/// <summary>One component (e.g. "ELECTRICAL SYSTEM: 12V/24V/48V BATTERY") and how often it was reported.</summary>
/// <param name="Complaints">Distinct complaints that mention this component.</param>
/// <param name="Crashes">How many of those complaints involved a crash.</param>
/// <param name="Fires">How many of those complaints involved a fire.</param>
public sealed record ProblemArea(
    string Component,
    int Complaints,
    int Crashes,
    int Fires);
