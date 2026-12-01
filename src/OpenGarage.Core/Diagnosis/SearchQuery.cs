using System.Text.RegularExpressions;

namespace OpenGarage.Core.Diagnosis;

/// <summary>
/// The full-text queries for one questionnaire state, in Postgres <c>websearch_to_tsquery</c>
/// syntax ("a or b": a complaint needs only some of the words).
/// </summary>
/// <remarks>
/// Ranking is two-level. First <see cref="Concepts"/>: each chosen answer and each of the user's
/// words is one concept, and complaints matching more concepts rank higher. Then, between
/// complaints that match the same number, <c>ts_rank_cd</c> on <see cref="Rank"/> (how often and
/// how close together the words appear). Without the first level, one common word repeated many
/// times ("air" in "air bag") could outrank a complaint that matches everything the user said.
/// </remarks>
/// <param name="Rank">Answer terms plus the user's words, for the tie-breaking score.</param>
/// <param name="Text">Just the user's words: a complaint must match at least one of them.</param>
/// <param name="Concepts">One query per answer and per user word, for coverage.</param>
public sealed partial record SearchQuery(string Rank, string Text, IReadOnlyList<string> Concepts)
{
    public static readonly SearchQuery None = new("", "", []);

    public bool IsEmpty => Rank.Length == 0;

    public static SearchQuery From(IEnumerable<string> answerIds, string? text)
    {
        ArgumentNullException.ThrowIfNull(answerIds);

        var textWords = Words(text);
        var answerTerms = answerIds
            .Select(Questionnaire.Find)
            .OfType<AnswerDefinition>()
            .Select(a => Words(a.Terms))
            .Where(words => words.Count > 0)
            .ToList();
        var rankWords = answerTerms.SelectMany(w => w).Concat(textWords).Distinct(StringComparer.OrdinalIgnoreCase);
        var concepts = answerTerms.Select(words => string.Join(" or ", words)).Concat(textWords).ToList();

        return new SearchQuery(string.Join(" or ", rankWords), string.Join(" or ", textWords), concepts);
    }

    /// <summary>
    /// Letters, digits and apostrophes only. Drops the words websearch_to_tsquery treats as
    /// syntax ("or", leading "-", quotes), so user input can't change the query's meaning.
    /// </summary>
    public static IReadOnlyList<string> Words(string? text) =>
        NonWord().Split(text ?? "")
            .Select(w => w.Trim('\''))
            .Where(w => w.Length > 0 && !w.Equals("or", StringComparison.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

    [GeneratedRegex(@"[^\p{L}\p{N}']+")]
    private static partial Regex NonWord();
}
