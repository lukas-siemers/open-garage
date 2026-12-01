using Npgsql;
using OpenGarage.Api.Endpoints;
using OpenGarage.Core.Complaints;
using OpenGarage.Core.Diagnosis;
using OpenGarage.Core.Vehicles;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();

// One NpgsqlDataSource for the whole app: it owns the connection pool.
builder.Services.AddSingleton(sp =>
{
    var connectionString = sp.GetRequiredService<IConfiguration>().GetConnectionString("OpenGarage");
    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException("ConnectionStrings:OpenGarage is not configured.");
    }

    return NpgsqlDataSource.Create(connectionString);
});
builder.Services.AddSingleton<ComplaintQueries>();
builder.Services.AddSingleton<VehicleCatalog>();
builder.Services.AddSingleton<VehicleComplaintStore>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// All endpoints live under /api so the web app and the API can share one hostname.
var api = app.MapGroup("/api");

api.MapGet("/health", () => Results.Ok(new { status = "ok" }))
   .WithName("Health");

api.MapVehicleEndpoints();
api.MapDiagnosisEndpoints();

app.Run();
