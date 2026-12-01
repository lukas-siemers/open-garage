using System.Text.RegularExpressions;

namespace OpenGarage.Core.Diagnosis;

/// <summary>One answer a user can pick, and how to tell whether a complaint matches it.</summary>
public sealed class AnswerDefinition
{
    private readonly Func<VehicleComplaint, bool> _matches;

    private AnswerDefinition(string id, string label, Regex? pattern, Func<VehicleComplaint, bool> matches)
    {
        Id = id;
        Label = label;
        Pattern = pattern;
        _matches = matches;
    }

    public string Id { get; }

    public string Label { get; }

    /// <summary>Words to find in the complaint text, or null for answers based on fields (crash, fire).</summary>
    public Regex? Pattern { get; }

    public bool Matches(VehicleComplaint complaint) => _matches(complaint);

    /// <summary>Matches when the owner's description contains one of the words in <paramref name="pattern"/>.</summary>
    public static AnswerDefinition Keywords(string id, string label, string pattern)
    {
        var regex = new Regex(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
        return new AnswerDefinition(id, label, regex, c => regex.IsMatch(c.Description));
    }

    /// <summary>Matches on a structured field of the complaint rather than its text.</summary>
    public static AnswerDefinition Field(string id, string label, Func<VehicleComplaint, bool> matches) =>
        new(id, label, null, matches);
}

public sealed record QuestionDefinition(string Id, string Title, string Hint, IReadOnlyList<AnswerDefinition> Answers);

/// <summary>
/// The fixed questions (version 1 of the questionnaire). Picking an answer keeps only complaints
/// that match it, so every answer narrows the list.
/// </summary>
/// <remarks>
/// Text answers are keyword matches on the owner's description. That is a deliberately simple
/// baseline: it can't tell "warning light came on" from "no warning light", which is what
/// full-text ranking and embeddings will improve on later. The "where" question is not here:
/// its answers come from the components of the chosen vehicle (see <see cref="Diagnoser"/>).
/// </remarks>
public static class Questionnaire
{
    public static readonly IReadOnlyList<QuestionDefinition> Questions =
    [
        new("when", "When does it happen?", "Pick any that apply",
        [
            AnswerDefinition.Keywords("when.starting", "Starting the car", @"\b(start\w*|crank\w*|ignition|push button)\b"),
            AnswerDefinition.Keywords("when.highway", "Highway / high speed", @"highway|freeway|interstate|\b\d{2,3}\s?mph\b|high speeds?"),
            AnswerDefinition.Keywords("when.turning", "Turning", @"\bturn(s|ed|ing)?\b|\bcorner\w*"),
            AnswerDefinition.Keywords("when.braking", "Braking", @"\bbrak\w*"),
            AnswerDefinition.Keywords("when.parked", "Parked / idling", @"\bpark(ed|ing)?\b|\bidl\w*"),
            AnswerDefinition.Keywords("when.cold", "Cold weather", @"\bcold\b|\bwinter\b|\bfreez\w*"),
            AnswerDefinition.Keywords("when.hot", "Hot weather", @"\bhot\b|\bheat\b|\bsummer\b"),
        ]),
        new("notice", "What do you notice?", "Signals and sensations",
        [
            AnswerDefinition.Keywords("notice.light", "Warning light or message", @"warning|check engine|dash(board)? (light|message|notification)|\blights? (came|come|comes|turned) on"),
            AnswerDefinition.Keywords("notice.noise", "Noise", @"noise|sound|\bclick\w*|\bgrind\w*|\bsqueal\w*|\brattl\w*|\bwhin\w*|\bknock\w*"),
            AnswerDefinition.Keywords("notice.smell", "Smell", @"\bsmell\w*|\bodor\w*|\bfumes\b"),
            AnswerDefinition.Keywords("notice.vibration", "Vibration / shaking", @"\bvibrat\w*|\bshak\w*|\bshudder\w*"),
            AnswerDefinition.Keywords("notice.stiff", "Stiff or heavy steering", @"\bstiff\w*|hard to (turn|steer)|\bheavy\b|lock(ed|s|ing)? up"),
            AnswerDefinition.Keywords("notice.power", "Loss of power / stalling", @"\bstall\w*|loss of power|lost power|shut(s)? (off|down)|\bdied\b"),
            AnswerDefinition.Keywords("notice.leak", "Leak", @"\bleak\w*|\bdripp\w*"),
            AnswerDefinition.Keywords("notice.smoke", "Smoke", @"\bsmok\w*"),
        ]),
        new("context", "Anything else?", "Context owners often mention",
        [
            AnswerDefinition.Keywords("context.recall", "A recall was mentioned", @"\brecall\w*"),
            AnswerDefinition.Keywords("context.dealer", "Went to a dealer", @"\bdealer\w*"),
            AnswerDefinition.Field("context.crash", "There was a crash", c => c.Crash),
            AnswerDefinition.Field("context.fire", "There was a fire", c => c.Fire),
        ]),
    ];

    private static readonly Dictionary<string, AnswerDefinition> ById =
        Questions.SelectMany(q => q.Answers).ToDictionary(a => a.Id, StringComparer.Ordinal);

    public static AnswerDefinition? Find(string id) => ById.GetValueOrDefault(id);
}
