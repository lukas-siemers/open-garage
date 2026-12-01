using OpenGarage.Core.Diagnosis;

namespace OpenGarage.Core.Tests;

public class SearchQueryTests
{
    [Fact]
    public void CombinesAnswerTermsAndUserWordsWithOr()
    {
        var query = SearchQuery.From(["notice.smoke"], "engine stalled");

        Assert.Equal("smoke or engine or stalled", query.Rank);
        Assert.Equal("engine or stalled", query.Text);
        Assert.Equal(["smoke", "engine", "stalled"], query.Concepts); // one per answer, one per word
    }

    [Fact]
    public void StripsSearchSyntaxSoUserInputCannotChangeTheQuery()
    {
        Assert.Equal(["won't", "start", "battery"], SearchQuery.Words("\"won't\" -start OR battery!"));
    }

    [Fact]
    public void IsEmptyWithoutAnswersOrText()
    {
        Assert.True(SearchQuery.From([], "  ").IsEmpty);
        Assert.True(SearchQuery.From(["context.crash"], null).IsEmpty); // field answers have no words
    }
}
