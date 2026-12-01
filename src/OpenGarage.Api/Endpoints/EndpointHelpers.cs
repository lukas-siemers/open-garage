using Microsoft.AspNetCore.Http.HttpResults;
using Npgsql;

namespace OpenGarage.Api.Endpoints;

/// <summary>Validation and database-error handling shared by the endpoint files.</summary>
public static partial class EndpointHelpers
{
    public static void RequireText(Dictionary<string, string[]> errors, string field, string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors[field] = [$"{char.ToUpperInvariant(field[0])}{field[1..]} is required."];
        }
    }

    public static void RequireYear(Dictionary<string, string[]> errors, int? year)
    {
        if (year is not (>= 1900 and <= 2100))
        {
            errors["year"] = ["Year must be between 1900 and 2100."];
        }
    }

    /// <summary>
    /// Runs a database query and returns 200 with its result, or turns the two most common
    /// local-setup problems into clear 503 messages instead of a bare 500.
    /// </summary>
    public static async Task<Results<Ok<T>, ValidationProblem, ProblemHttpResult>> QueryAsync<T>(
        Func<Task<T>> query,
        ILoggerFactory loggerFactory)
    {
        try
        {
            return TypedResults.Ok(await query());
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UndefinedTable)
        {
            return TypedResults.Problem(
                title: "No complaint data loaded yet",
                detail: "Load data with: dotnet run --project src/OpenGarage.Ingestion -- load-complaints "
                        + "(or run 'build-vehicles' if complaints are already loaded)",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UndefinedColumn)
        {
            return TypedResults.Problem(
                title: "Database needs an update",
                detail: "The database is missing a newer column. Run: dotnet run --project src/OpenGarage.Ingestion -- migrate",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
        catch (NpgsqlException ex) when (ex is not PostgresException)
        {
            LogDatabaseUnavailable(loggerFactory.CreateLogger("OpenGarage.Api"), ex);
            return TypedResults.Problem(
                title: "Database unavailable",
                detail: "Could not connect to Postgres. Is 'docker compose up -d' running?",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Could not reach the database")]
    private static partial void LogDatabaseUnavailable(ILogger logger, Exception ex);
}
