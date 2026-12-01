namespace OpenGarage.Core.Diagnosis;

/// <summary>What the user has answered so far.</summary>
/// <param name="Area">Chosen component (NHTSA name, e.g. "STEERING"), or null.</param>
/// <param name="Answers">Ids of chosen answers, e.g. "when.turning" (see <see cref="Questionnaire"/>).</param>
/// <param name="Text">Free text; every word must appear in the complaint.</param>
/// <param name="Take">How many matching complaints to return.</param>
/// <param name="Ranking">How to order matches; <see cref="Ranking.Newest"/> is the old baseline.</param>
public sealed record DiagnosisRequest(
    string? Area,
    IReadOnlyCollection<string> Answers,
    string? Text,
    int Take,
    Ranking Ranking = Ranking.Relevance);

public enum Ranking
{
    /// <summary>
    /// Full-text relevance: complaints matching more of the answers' terms and the user's words
    /// come first. Free text keeps complaints that contain at least one of the words.
    /// </summary>
    Relevance,

    /// <summary>
    /// The first version, kept as a baseline for the eval: newest first, and free text keeps only
    /// complaints that contain every word exactly.
    /// </summary>
    Newest,
}

/// <param name="RankedBy">"relevance", or "newest" when there is nothing to rank by yet.</param>
public sealed record DiagnosisResult(
    int TotalComplaints,
    int Matching,
    string RankedBy,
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

/// <param name="Relevance">Full-text score; only meaningful relative to the other results.</param>
/// <param name="Highlights">Words in the description that matched the chosen answers, for highlighting.</param>
public sealed record MatchedComplaint(
    long OdiNo,
    IReadOnlyList<string> Components,
    bool Crash,
    bool Fire,
    DateOnly? IncidentDate,
    int? Miles,
    string Description,
    double Relevance,
    IReadOnlyList<string> Highlights);

/// <summary>
/// The questionnaire logic: filters one vehicle's complaints by the user's answers and works out
/// how much each remaining answer would narrow them further, then orders the matches. No database
/// here, so it is easy to unit test; <see cref="VehicleComplaintStore"/> loads the complaints and
/// their full-text scores (<see cref="VehicleComplaint.Relevance"/>).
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
        var words = SearchQuery.Words(request.Text);
        var area = string.IsNullOrWhiteSpace(request.Area) ? null : request.Area.Trim().ToUpperInvariant();

        var relevance = request.Ranking == Ranking.Relevance;
        bool TextMatches(VehicleComplaint c) => relevance
            ? c.TextMatch // at least one word, stemmed (computed by Postgres)
            : words.All(w => c.Description.Contains(w, StringComparison.OrdinalIgnoreCase)); // baseline: every word, exactly

        // Everything except the area, so the area bars can show "what if I picked this area instead".
        var withoutArea = complaints.Where(c => answers.All(a => a.Matches(c)) && TextMatches(c)).ToList();
        var matching = area is null ? withoutArea : withoutArea.Where(c => c.Components.Contains(area)).ToList();

        // Most relevant first; ties (and everything, when there is nothing to rank by) newest first.
        // OrderBy is stable, so equal scores keep the store's newest-first order.
        var ranked = relevance && matching.Any(c => c.Relevance > 0);
        if (ranked)
        {
            matching = matching.OrderByDescending(c => c.Relevance).ToList();
        }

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
                c.OdiNo, c.Components, c.Crash, c.Fire, c.IncidentDate, c.Miles, c.Description, c.Relevance,
                Highlights(c, answers, words)))
            .ToList();

        return new DiagnosisResult(complaints.Count, matching.Count, ranked ? "relevance" : "newest", questions, page);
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

    private static List<string> Highlights(VehicleComplaint complaint, List<AnswerDefinition> answers, IReadOnlyList<string> words)
    {
        var found = new List<string>();
        foreach (var answer in answers)
        {
            if (answer.Pattern is { } pattern)
            {
                found.AddRange(pattern.Matches(complaint.Description).Select(m => m.Value));
            }
        }

        // Very short typed words ("up", "on") are mostly stop words Postgres ignores; highlighting them is noise.
        found.AddRange(words.Where(w => w.Length > 2));
        return found.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }
}
