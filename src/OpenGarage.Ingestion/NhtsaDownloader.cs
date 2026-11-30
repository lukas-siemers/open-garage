using System.IO.Compression;

namespace OpenGarage.Ingestion;

/// <summary>Downloads NHTSA bulk files. See docs/data-sources.md.</summary>
public static class NhtsaDownloader
{
    private const string ComplaintsUrl = "https://static.nhtsa.gov/odi/ffdd/cmpl/FLAT_CMPL.zip";

    /// <summary>
    /// Downloads FLAT_CMPL.zip into <paramref name="rawDir"/>, extracts it into
    /// <paramref name="extractedDir"/>, and returns the path of the extracted .txt file.
    /// </summary>
    public static async Task<string> DownloadComplaintsAsync(string rawDir, string extractedDir, CancellationToken ct)
    {
        Directory.CreateDirectory(rawDir);
        var zipPath = Path.Combine(rawDir, "FLAT_CMPL.zip");

        using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(15) };
        using (var response = await http.GetAsync(ComplaintsUrl, HttpCompletionOption.ResponseHeadersRead, ct))
        {
            response.EnsureSuccessStatusCode();
            await using var source = await response.Content.ReadAsStreamAsync(ct);
            await using var target = File.Create(zipPath);
            await source.CopyToAsync(target, ct);
        }

        Directory.CreateDirectory(extractedDir);
        ZipFile.ExtractToDirectory(zipPath, extractedDir, overwriteFiles: true);

        return Directory.GetFiles(extractedDir, "*.txt").FirstOrDefault()
            ?? throw new InvalidOperationException($"No .txt file found after extracting {zipPath}.");
    }
}
