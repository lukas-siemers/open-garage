using Microsoft.AspNetCore.Http.HttpResults;
using static OpenGarage.Api.Endpoints.EndpointHelpers;
using OpenGarage.Core.Complaints;
using OpenGarage.Core.Vehicles;

namespace OpenGarage.Api.Endpoints;

public static class VehicleEndpoints
{
    private const int DefaultLimit = 10;
    private const int MaxLimit = 25;

    public static RouteGroupBuilder MapVehicleEndpoints(this RouteGroupBuilder api)
    {
        // Pickers, called one after another as the user chooses:
        //   GET /api/vehicles/years
        //   GET /api/vehicles/makes?year=2018
        //   GET /api/vehicles/models?year=2018&make=HONDA
        api.MapGet("/vehicles/years", GetYearsAsync)
           .WithName("GetYears")
           .WithSummary("All model years that have complaints, newest first.");

        api.MapGet("/vehicles/makes", GetMakesAsync)
           .WithName("GetMakes")
           .WithSummary("Makes with complaints for one model year, most-reported first.");

        api.MapGet("/vehicles/models", GetModelsAsync)
           .WithName("GetModels")
           .WithSummary("Models of one make with complaints for one model year, most-reported first.");

        // GET /api/vehicles/top-problems?make=HONDA&model=CIVIC&year=2018
        api.MapGet("/vehicles/top-problems", GetTopProblemsAsync)
           .WithName("GetTopProblems")
           .WithSummary("Most-reported problem areas for a vehicle, from NHTSA owner complaints.");

        return api;
    }

    private static Task<Results<Ok<IReadOnlyList<YearCount>>, ValidationProblem, ProblemHttpResult>> GetYearsAsync(
        VehicleCatalog catalog,
        ILoggerFactory loggerFactory,
        CancellationToken ct) =>
        QueryAsync(() => catalog.GetYearsAsync(ct), loggerFactory);

    private static Task<Results<Ok<IReadOnlyList<NamedCount>>, ValidationProblem, ProblemHttpResult>> GetMakesAsync(
        int? year,
        VehicleCatalog catalog,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        RequireYear(errors, year);

        return errors.Count > 0
            ? Task.FromResult<Results<Ok<IReadOnlyList<NamedCount>>, ValidationProblem, ProblemHttpResult>>(TypedResults.ValidationProblem(errors))
            : QueryAsync(() => catalog.GetMakesAsync(year!.Value, ct), loggerFactory);
    }

    private static Task<Results<Ok<IReadOnlyList<NamedCount>>, ValidationProblem, ProblemHttpResult>> GetModelsAsync(
        int? year,
        string? make,
        VehicleCatalog catalog,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();
        RequireYear(errors, year);
        RequireText(errors, "make", make);

        return errors.Count > 0
            ? Task.FromResult<Results<Ok<IReadOnlyList<NamedCount>>, ValidationProblem, ProblemHttpResult>>(TypedResults.ValidationProblem(errors))
            : QueryAsync(() => catalog.GetModelsAsync(year!.Value, make!, ct), loggerFactory);
    }

    private static Task<Results<Ok<VehicleProblems>, ValidationProblem, ProblemHttpResult>> GetTopProblemsAsync(
        string? make,
        string? model,
        int? year,
        int? limit,
        ComplaintQueries queries,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        // 1. Validate the input. Problems come back to the browser as a 400 with per-field messages.
        var errors = new Dictionary<string, string[]>();
        RequireText(errors, "make", make);
        RequireText(errors, "model", model);
        RequireYear(errors, year);

        if (errors.Count > 0)
        {
            return Task.FromResult<Results<Ok<VehicleProblems>, ValidationProblem, ProblemHttpResult>>(TypedResults.ValidationProblem(errors));
        }

        // 2. Query the database, and 3. return JSON (records serialize with camelCase names).
        return QueryAsync(
            () => queries.GetTopProblemsAsync(make!, model!, year!.Value, Math.Clamp(limit ?? DefaultLimit, 1, MaxLimit), ct),
            loggerFactory);
    }
}
