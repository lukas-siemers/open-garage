namespace OpenGarage.Core.Evaluation;

/// <summary>
/// Standard retrieval metrics. <c>ranked</c> is what the system returned, best first;
/// <c>relevant</c> is what a person marked as correct for the question (the eval labels).
/// </summary>
public static class RetrievalMetrics
{
    /// <summary>Of the top k results, the share that are relevant. "Is the first page useful?"</summary>
    public static double PrecisionAt(IReadOnlyList<long> ranked, IReadOnlySet<long> relevant, int k)
    {
        ArgumentNullException.ThrowIfNull(ranked);
        ArgumentNullException.ThrowIfNull(relevant);
        return k <= 0 ? 0 : ranked.Take(k).Count(relevant.Contains) / (double)k;
    }

    /// <summary>Of all relevant items, the share found in the top k. "Did we miss much?"</summary>
    public static double RecallAt(IReadOnlyList<long> ranked, IReadOnlySet<long> relevant, int k)
    {
        ArgumentNullException.ThrowIfNull(ranked);
        ArgumentNullException.ThrowIfNull(relevant);
        return relevant.Count == 0 ? 0 : ranked.Take(k).Count(relevant.Contains) / (double)relevant.Count;
    }

    /// <summary>1 / position of the first relevant result (1 = first, 0.5 = second, 0 = none). "How far down is the first good answer?"</summary>
    public static double ReciprocalRank(IReadOnlyList<long> ranked, IReadOnlySet<long> relevant)
    {
        ArgumentNullException.ThrowIfNull(ranked);
        ArgumentNullException.ThrowIfNull(relevant);
        for (var i = 0; i < ranked.Count; i++)
        {
            if (relevant.Contains(ranked[i]))
            {
                return 1.0 / (i + 1);
            }
        }

        return 0;
    }
}
