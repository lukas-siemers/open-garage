using Microsoft.AspNetCore.Http.HttpResults;
using Npgsql;
using OpenGarage.Core.Complaints;

namespace OpenGarage.Api.Endpoints;

public static partial class VehicleEndpoints
{
    private const int DefaultLimit = 10;
    private const int MaxLimit = 25;

    public static RouteGroupBuilder MapVehicleEndpoints(this RouteGroupBuilder api)
    {
        // GET /api/vehicles/top-problems?make=HONDA&model=CIVIC&year=2018
        api.MapGet("/vehicles/top-problems", GetTopProblemsAsync)
           .WithName("GetTopProblems")
           .WithSummary("Most-reported problem areas for a vehicle, from NHTSA owner complaints.");

        return api;
    }

    private static async Task<Results<Ok<VehicleProblems>, ValidationProblem, ProblemHttpResult>> GetTopProblemsAsync(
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
        if (string.IsNullOrWhiteSpace(make))
        {
            errors["make"] = ["Make is required."];
        }

        if (string.IsNullOrWhiteSpace(model))
        {
            errors["model"] = ["Model is required."];
        }

        if (year is not (>= 1900 and <= 2100))
        {
            errors["year"] = ["Year must be between 1900 and 2100."];
        }

        if (errors.Count > 0)
        {
            return TypedResults.ValidationProblem(errors);
        }

        // 2. Query the database. Turn the two most common local-setup problems into clear messages.
        try
        {
            var result = await queries.GetTopProblemsAsync(
                make!, model!, year!.Value, Math.Clamp(limit ?? DefaultLimit, 1, MaxLimit), ct);

            // 3. Return JSON. ASP.NET serializes the record with camelCase property names.
            return TypedResults.Ok(result);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UndefinedTable)
        {
            return TypedResults.Problem(
                title: "No complaint data loaded yet",
                detail: "Load data with: dotnet run --project src/OpenGarage.Ingestion -- load-complaints",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
        catch (NpgsqlException ex) when (ex is not PostgresException)
        {
            LogDatabaseUnavailable(loggerFactory.CreateLogger(nameof(VehicleEndpoints)), ex);
            return TypedResults.Problem(
                title: "Database unavailable",
                detail: "Could not connect to Postgres. Is 'docker compose up -d' running?",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Could not reach the database")]
    private static partial void LogDatabaseUnavailable(ILogger logger, Exception ex);
}
