using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using OpenGarage.Core.Diagnosis;
using static OpenGarage.Api.Endpoints.EndpointHelpers;

namespace OpenGarage.Api.Endpoints;

public static class DiagnosisEndpoints
{
    private const int DefaultTake = 20;
    private const int MaxTake = 200;

    public static RouteGroupBuilder MapDiagnosisEndpoints(this RouteGroupBuilder api)
    {
        // GET /api/vehicles/diagnose?year=2018&make=HONDA&model=CIVIC
        //     &area=STEERING&answer=when.turning&answer=notice.light&text=clicking&take=20
        //     [&ranking=newest]   (the old order, for comparison; default is relevance)
        api.MapGet("/vehicles/diagnose", DiagnoseAsync)
           .WithName("Diagnose")
           .WithSummary("Questionnaire: filter a vehicle's complaints by the user's answers, with "
                        + "how many complaints each further answer would leave.");

        return api;
    }

    private static async Task<Results<Ok<DiagnosisResult>, ValidationProblem, ProblemHttpResult>> DiagnoseAsync(
        int? year,
        string? make,
        string? model,
        string? area,
        [FromQuery] string[]? answer,
        string? text,
        int? take,
        string? ranking,
        VehicleComplaintStore store,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        RequireYear(errors, year);
        RequireText(errors, "make", make);
        RequireText(errors, "model", model);
        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        var order = string.Equals(ranking, "newest", StringComparison.OrdinalIgnoreCase) ? Ranking.Newest : Ranking.Relevance;
        var request = new DiagnosisRequest(area, answer ?? [], text, Math.Clamp(take ?? DefaultTake, 1, MaxTake), order);

        // 1. Load the vehicle's complaints with full-text scores (database),
        // 2. apply the answers and order the matches (plain C#, unit tested).
        var search = SearchQuery.From(request.Answers, request.Text);
        return await QueryAsync(
            async () => Diagnoser.Evaluate(await store.LoadAsync(year!.Value, make!, model!, search, ct), request),
            loggerFactory);
    }
}
