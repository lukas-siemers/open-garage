using System.Globalization;

namespace OpenGarage.Core.Complaints;

/// <summary>
/// Parses one tab-delimited line of NHTSA's complaints flat file.
/// The file has no header row and 51 fields per record. Dates are YYYYMMDD.
/// Unknown values are blank, and an unknown model year is 9999.
/// </summary>
public static class ComplaintParser
{
    public const int FieldCount = 51;

    // Zero-based indexes into the tab-separated fields (dictionary field number minus one).
    private const int CmplIdField = 0;
    private const int OdiNoField = 1;
    private const int ManufacturerField = 2;
    private const int MakeField = 3;
    private const int ModelField = 4;
    private const int YearField = 5;
    private const int CrashField = 6;
    private const int IncidentDateField = 7;
    private const int FireField = 8;
    private const int InjuredField = 9;
    private const int DeathsField = 10;
    private const int ComponentField = 11;
    private const int StateField = 13;
    private const int ReceivedDateField = 16;
    private const int MilesField = 17;
    private const int OccurrencesField = 18;
    private const int DescriptionField = 19;

    /// <summary>Returns the parsed complaint, or null if the line is malformed.</summary>
    public static Complaint? Parse(string line)
    {
        var f = line.Split('\t');
        if (f.Length != FieldCount)
        {
            return null;
        }

        if (!long.TryParse(f[CmplIdField].Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var cmplId))
        {
            return null;
        }

        return new Complaint(
            CmplId: cmplId,
            OdiNo: ParseLong(f[OdiNoField]),
            Manufacturer: Text(f[ManufacturerField]),
            Make: Text(f[MakeField]),
            Model: Text(f[ModelField]),
            ModelYear: ParseYear(f[YearField]),
            Crash: YesNo(f[CrashField]),
            Fire: YesNo(f[FireField]),
            IncidentDate: ParseDate(f[IncidentDateField]),
            Injured: ParseInt(f[InjuredField]),
            Deaths: ParseInt(f[DeathsField]),
            Component: Text(f[ComponentField]),
            State: Text(f[StateField]),
            ReceivedDate: ParseDate(f[ReceivedDateField]),
            Miles: ParseInt(f[MilesField]),
            Occurrences: ParseInt(f[OccurrencesField]),
            Description: Text(f[DescriptionField]));
    }

    private static string? Text(string value)
    {
        var trimmed = value.Trim();
        return trimmed.Length == 0 ? null : trimmed;
    }

    private static bool? YesNo(string value) => value.Trim() switch
    {
        "Y" => true,
        "N" => false,
        _ => null,
    };

    private static int? ParseInt(string value) =>
        int.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var result) ? result : null;

    private static long? ParseLong(string value) =>
        long.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var result) ? result : null;

    private static int? ParseYear(string value)
    {
        var year = ParseInt(value);
        // 9999 means "unknown"; anything outside a plausible range is treated the same way.
        return year is >= 1900 and <= 2100 ? year : null;
    }

    private static DateOnly? ParseDate(string value) =>
        DateOnly.TryParseExact(value.Trim(), "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date
            : null;
}
