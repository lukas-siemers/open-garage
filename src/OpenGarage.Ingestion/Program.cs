// Ingestion CLI: downloads and loads NHTSA flat files into Postgres.
// See docs/data-sources.md. Run from the repository root.
//
//   dotnet run --project src/OpenGarage.Ingestion -- download-complaints
//   dotnet run --project src/OpenGarage.Ingestion -- load-complaints [--file <path>] [--make <NAME>]... [--min-year <YYYY>]
//   dotnet run --project src/OpenGarage.Ingestion -- build-vehicles
//   dotnet run --project src/OpenGarage.Ingestion -- migrate
//
// Connection: OPENGARAGE_CONNECTION, or the local docker-compose database by default.

using OpenGarage.Ingestion;

const string DefaultConnection = "Host=localhost;Port=5432;Database=opengarage;Username=opengarage;Password=opengarage";
const string DefaultComplaintsFile = "data/extracted/FLAT_CMPL.txt";

var connection = Environment.GetEnvironmentVariable("OPENGARAGE_CONNECTION") ?? DefaultConnection;
var command = args.FirstOrDefault();

using var cts = new CancellationTokenSource();
Console.CancelKeyPress += (_, e) =>
{
    e.Cancel = true;
    cts.Cancel();
};

switch (command)
{
    case "download-complaints":
    {
        var file = await NhtsaDownloader.DownloadComplaintsAsync("data/raw", "data/extracted", cts.Token);
        Console.WriteLine($"Complaints file ready: {file}");
        return 0;
    }

    case "load-complaints":
    {
        var file = ArgValue(args, "--file") ?? DefaultComplaintsFile;
        var makes = ArgValues(args, "--make");
        var minYearText = ArgValue(args, "--min-year");
        int? minYear = minYearText is null ? null : int.Parse(minYearText, System.Globalization.CultureInfo.InvariantCulture);

        if (!File.Exists(file))
        {
            Console.Error.WriteLine($"File not found: {file}. Run 'download-complaints' first, or pass --file.");
            return 1;
        }

        var scope = (makes.Count == 0 ? "all makes" : string.Join(", ", makes))
                    + (minYear is null ? "" : $", model year {minYear}+");
        Console.WriteLine($"Loading complaints from {file} ({scope})...");

        var result = await ComplaintLoader.LoadAsync(connection, file, makes, minYear, cts.Token);
        Console.WriteLine($"Written: {result.Written:N0}  Filtered out: {result.Filtered:N0}  Malformed: {result.Malformed:N0}");
        Console.WriteLine($"Vehicle catalog: {result.Vehicles:N0} make/model/year combinations");
        return 0;
    }

    case "build-vehicles":
    case "migrate": // applies schema updates; same work as build-vehicles
    {
        var vehicles = await ComplaintLoader.BuildVehiclesAsync(connection, cts.Token);
        Console.WriteLine($"Vehicle catalog: {vehicles:N0} make/model/year combinations");
        return 0;
    }

    default:
        PrintUsage();
        return command is null ? 0 : 1;
}

static List<string> ArgValues(string[] args, string name)
{
    var values = new List<string>();
    for (var i = 0; i < args.Length - 1; i++)
    {
        if (args[i] == name)
        {
            values.Add(args[i + 1]);
        }
    }

    return values;
}

static string? ArgValue(string[] args, string name) => ArgValues(args, name).FirstOrDefault();

static void PrintUsage()
{
    Console.WriteLine("""
        open-garage ingestion

          download-complaints                     Download and extract NHTSA FLAT_CMPL.zip into data/
          load-complaints [options]               Load complaints into Postgres
            --file <path>                         Default: data/extracted/FLAT_CMPL.txt
            --make <NAME>                         Repeat to load several makes. Default: all
            --min-year <YYYY>                     Only model years >= YYYY
          build-vehicles                          Rebuild the make/model/year catalog from loaded complaints
          migrate                                 Apply schema updates to an existing database (same as build-vehicles)
                                                  (load-complaints also does this automatically)
        """);
}
