using OpenGarage.Core.Evaluation;

namespace OpenGarage.Core.Tests;

public class RetrievalMetricsTests
{
    private static readonly long[] Ranked = [5, 1, 7, 2, 9];
    private static readonly HashSet<long> Relevant = [1, 2, 3];

    [Fact]
    public void PrecisionIsTheShareOfTopKThatIsRelevant() =>
        Assert.Equal(0.5, RetrievalMetrics.PrecisionAt(Ranked, Relevant, 4)); // 1 and 2 in the top 4

    [Fact]
    public void RecallIsTheShareOfRelevantFoundInTopK() =>
        Assert.Equal(2 / 3.0, RetrievalMetrics.RecallAt(Ranked, Relevant, 5)); // 3 was never returned

    [Fact]
    public void ReciprocalRankUsesTheFirstRelevantPosition()
    {
        Assert.Equal(0.5, RetrievalMetrics.ReciprocalRank(Ranked, Relevant)); // first hit at position 2
        Assert.Equal(0, RetrievalMetrics.ReciprocalRank([8, 9], Relevant));
    }
}
