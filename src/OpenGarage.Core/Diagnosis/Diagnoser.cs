namespace OpenGarage.Core.Diagnosis;

/// <summary>What the user has answered so far.</summary>
/// <param name="Area">Chosen component (NHTSA name, e.g. "STEERING"), or null.</param>
/// <param name="Answers">Ids of chosen answers, e.g. "when.turning" (see <see cref="Questionnaire"/>).</param>
/// <param name="Text">Free text; every word must appear in the complaint.</param>
/// <param name="Take">How many matching complaints to return.</param>
public sealed record DiagnosisRequest(string? Area, IReadOnlyCollection<string> Answers, string? Text, int Take);

public sealed record DiagnosisResult(
    int TotalComplaints,
    int Matching,
    IReadOnlyList<QuestionResult> Questions,
    IReadOnlyList<MatchedComplaint> Complaints);

/// <param name="SingleChoice">True when only one answer can be picked (the area).</param>
public sealed record QuestionResult(
    string Id,
    string Title,
    string Hint,
    bool SingleChoice,
    IReadOnlyList<AnswerResult> Answers);

/// <param name="Count">
/// If selected: how many complaints match now. If not: how many would match if it were picked.
/// That number is what tells the user how much an answer narrows things down.
/// </param>
public sealed record AnswerResult(string Id, string Label, int Count, bool Selected);

/// <param name="Highlights">Words in the description that matched the chosen answers, for highlighting.</param>
public sealed record MatchedComplaint(
    long OdiNo,
    IReadOnlyList<string> Components,
    bool Crash,
    bool Fire,
    DateOnly? IncidentDate,
    int? Miles,
    string Description,
    IReadOnlyList<string> Highlights);

/// <summary>
/// The questionnaire logic: filters one vehicle's complaints by the user's answers and works out
/// how much each remaining answer would narrow them further. No database here, so it is easy to
/// unit test; <see cref="VehicleComplaintStore"/> loads the complaints.
/// </summary>
public static class Diagnoser
{
    public const string AreaQuestionId = "area";
    private const int MaxAreas = 10;

    public static DiagnosisResult Evaluate(IReadOnlyList<VehicleComplaint> complaints, DiagnosisRequest request)
    {
        ArgumentNullException.ThrowIfNull(complaints);
        ArgumentNullException.ThrowIfNull(request);

        // Unknown answer ids are ignored, so an old or edited link still works.
        var answers = request.Answers.Select(Questionnaire.Find).OfType<AnswerDefinition>().ToList();
        var words = (request.Text ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var area = string.IsNullOrWhiteSpace(request.Area) ? null : request.Area.Trim().ToUpperInvariant();

        // Everything except the area, so the area bars can show "what if I picked this area instead".
        var withoutArea = complaints
            .Where(c => answers.All(a => a.Matches(c)) && words.All(w => c.Description.Contains(w, StringComparison.OrdinalIgnoreCase)))
            .ToList();
        var matching = area is null ? withoutArea : withoutArea.Where(c => c.Components.Contains(area)).ToList();

        var questions = new List<QuestionResult> { AreaQuestion(complaints, withoutArea, area) };
        foreach (var question in Questionnaire.Questions)
        {
            questions.Add(new QuestionResult(
                question.Id,
                question.Title,
                question.Hint,
                SingleChoice: false,
                question.Answers
                    .Select(a =>
                    {
                        var selected = answers.Contains(a);
                        return new AnswerResult(a.Id, a.Label, selected ? matching.Count : matching.Count(a.Matches), selected);
                    })
                    .ToList()));
        }

        var page = matching
            .Take(Math.Max(request.Take, 0))
            .Select(c => new MatchedComplaint(
                c.OdiNo, c.Components, c.Crash, c.Fire, c.IncidentDate, c.Miles, c.Description, Highlights(c, answers, words)))
            .ToList();

        return new DiagnosisResult(complaints.Count, matching.Count, questions, page);
    }

    /// <summary>
    /// "Where is the problem?": the vehicle's most-reported components, so the options differ
    /// per vehicle. Counts follow the other answers; a chosen area always stays in the list.
    /// </summary>
    private static QuestionResult AreaQuestion(
        IReadOnlyList<VehicleComplaint> all, List<VehicleComplaint> withoutArea, string? area)
    {
        var top = all
            .SelectMany(c => c.Components)
            .GroupBy(c => c, StringComparer.Ordinal)
            .OrderByDescending(g => g.Count())
            .ThenBy(g => g.Key, StringComparer.Ordinal)
            .Select(g => g.Key)
            .Take(MaxAreas)
            .ToList();
        if (area is not null && !top.Contains(area))
        {
            top.Add(area);
        }

        var answers = top
            .Select(component => new AnswerResult(
                component,
                component,
                withoutArea.Count(c => c.Components.Contains(component)),
                component == area))
            .OrderByDescending(a => a.Count)
            .ToList();

        return new QuestionResult(
            AreaQuestionId, "Where is the problem?", "Most-reported areas for this vehicle", SingleChoice: true, answers);
    }

    private static List<string> Highlights(VehicleComplaint complaint, List<AnswerDefinition> answers, string[] words)
    {
        var found = new List<string>();
        foreach (var answer in answers)
        {
            if (answer.Pattern is { } pattern)
            {
                found.AddRange(pattern.Matches(complaint.Description).Select(m => m.Value));
            }
        }

        found.AddRange(words);
        return found.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }
}
