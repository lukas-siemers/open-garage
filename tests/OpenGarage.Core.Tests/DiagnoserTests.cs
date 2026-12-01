using OpenGarage.Core.Diagnosis;

namespace OpenGarage.Core.Tests;

public class DiagnoserTests
{
    private static readonly VehicleComplaint[] Complaints =
    [
        Complaint(1, ["STEERING"], "Steering became stiff when turning left. Warning light on dash."),
        Complaint(2, ["STEERING"], "Steering wheel shakes at highway speed."),
        Complaint(3, ["ELECTRICAL SYSTEM"], "Car would not start on a cold morning, clicking noise.", crash: false),
        Complaint(4, ["AIR BAGS", "ELECTRICAL SYSTEM"], "Airbag warning light stays on.", crash: true),
    ];

    private static VehicleComplaint Complaint(long id, string[] components, string text, bool crash = false) =>
        new(id, components, crash, Fire: false, IncidentDate: null, ReceivedDate: null, Miles: null, text);

    private static DiagnosisResult Run(
        string? area = null, string[]? answers = null, string? text = null, Ranking ranking = Ranking.Relevance) =>
        Diagnoser.Evaluate(Complaints, new DiagnosisRequest(area, answers ?? [], text, Take: 10, ranking));

    private static AnswerResult Answer(DiagnosisResult result, string id) =>
        result.Questions.SelectMany(q => q.Answers).Single(a => a.Id == id);

    [Fact]
    public void NoAnswersMatchesEverything()
    {
        var result = Run();

        Assert.Equal(4, result.TotalComplaints);
        Assert.Equal(4, result.Matching);
    }

    [Fact]
    public void AreaKeepsComplaintsThatNameThatComponent()
    {
        var result = Run(area: "electrical system");

        Assert.Equal([3L, 4L], result.Complaints.Select(c => c.OdiNo));
        Assert.True(Answer(result, "ELECTRICAL SYSTEM").Selected);
    }

    [Fact]
    public void EachAnswerNarrowsTheList()
    {
        var result = Run(area: "STEERING", answers: ["when.turning"]);

        Assert.Equal(1, result.Matching);
        Assert.Equal(1L, result.Complaints.Single().OdiNo);
    }

    [Fact]
    public void UnpickedAnswersShowHowManyWouldRemain()
    {
        var result = Run();

        Assert.Equal(2, Answer(result, "notice.light").Count); // complaints 1 and 4
        Assert.Equal(1, Answer(result, "context.crash").Count); // complaint 4
        Assert.Equal(2, Answer(result, "STEERING").Count);
    }

    [Fact]
    public void AreaCountsIgnoreTheChosenAreaSoUsersCanSwitch()
    {
        var result = Run(area: "STEERING", answers: ["notice.light"]);

        Assert.Equal(1, Answer(result, "STEERING").Count);
        Assert.Equal(1, Answer(result, "AIR BAGS").Count); // would match if picked instead
    }

    [Fact]
    public void NewestBaselineRequiresEveryWordOfFreeText()
    {
        Assert.Equal(1, Run(text: "cold clicking", ranking: Ranking.Newest).Matching);
        Assert.Equal(0, Run(text: "cold smoke", ranking: Ranking.Newest).Matching);
    }

    [Fact]
    public void RelevanceKeepsComplaintsWherePostgresFoundAWordAndRanksThem()
    {
        // Relevance and TextMatch come from Postgres (VehicleComplaintStore); here we set them by hand.
        VehicleComplaint[] scored =
        [
            Complaints[0] with { Relevance = 0.2, TextMatch = true },
            Complaints[1] with { Relevance = 0.9, TextMatch = true },
            Complaints[2] with { Relevance = 0.5, TextMatch = false },
            Complaints[3] with { Relevance = 0.0, TextMatch = true },
        ];

        var result = Diagnoser.Evaluate(scored, new DiagnosisRequest(null, [], "steering", Take: 10));

        Assert.Equal("relevance", result.RankedBy);
        Assert.Equal([2L, 1L, 4L], result.Complaints.Select(c => c.OdiNo));
    }

    [Fact]
    public void WithNothingToRankByResultsStayNewestFirst()
    {
        var result = Run();

        Assert.Equal("newest", result.RankedBy);
        Assert.Equal([1L, 2L, 3L, 4L], result.Complaints.Select(c => c.OdiNo));
    }

    [Fact]
    public void MatchedWordsAreReturnedForHighlighting()
    {
        // Newest: the exact-text filter narrows this to complaint 1 without Postgres scores.
        var result = Run(answers: ["notice.light"], text: "dash", ranking: Ranking.Newest);

        var complaint = Assert.Single(result.Complaints);
        Assert.Contains("Warning", complaint.Highlights);
        Assert.Contains("dash", complaint.Highlights);
    }

    [Fact]
    public void UnknownAnswerIdsAreIgnored()
    {
        Assert.Equal(4, Run(answers: ["not.a.real.answer"]).Matching);
    }
}
