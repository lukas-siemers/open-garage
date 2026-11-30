using OpenGarage.Core.Complaints;

namespace OpenGarage.Core.Tests;

public class ComplaintParserTests
{
    // Builds a 51-field line; unspecified fields are blank.
    private static string Line(params (int Field, string Value)[] values)
    {
        var fields = new string[ComplaintParser.FieldCount];
        Array.Fill(fields, string.Empty);
        foreach (var (field, value) in values)
        {
            fields[field - 1] = value; // dictionary field numbers are 1-based
        }

        return string.Join('\t', fields);
    }

    [Fact]
    public void ParsesCompleteRecord()
    {
        var line = Line(
            (1, "10234567"),
            (2, "11223344"),
            (3, "Ford Motor Company"),
            (4, "FORD  "),
            (5, "F-150"),
            (6, "2015"),
            (7, "Y"),
            (8, "20240315"),
            (9, "N"),
            (10, "1"),
            (11, "0"),
            (12, "POWER TRAIN:AUTOMATIC TRANSMISSION"),
            (14, "CA"),
            (17, "20240401"),
            (18, "85000"),
            (19, "2"),
            (20, "TRANSMISSION SLIPS BETWEEN GEARS.  "));

        var c = ComplaintParser.Parse(line);

        Assert.NotNull(c);
        Assert.Equal(10234567, c.CmplId);
        Assert.Equal(11223344, c.OdiNo);
        Assert.Equal("Ford Motor Company", c.Manufacturer);
        Assert.Equal("FORD", c.Make);
        Assert.Equal("F-150", c.Model);
        Assert.Equal(2015, c.ModelYear);
        Assert.True(c.Crash);
        Assert.False(c.Fire);
        Assert.Equal(new DateOnly(2024, 3, 15), c.IncidentDate);
        Assert.Equal(1, c.Injured);
        Assert.Equal(0, c.Deaths);
        Assert.Equal("POWER TRAIN:AUTOMATIC TRANSMISSION", c.Component);
        Assert.Equal("CA", c.State);
        Assert.Equal(new DateOnly(2024, 4, 1), c.ReceivedDate);
        Assert.Equal(85000, c.Miles);
        Assert.Equal(2, c.Occurrences);
        Assert.Equal("TRANSMISSION SLIPS BETWEEN GEARS.", c.Description);
    }

    [Fact]
    public void BlankFieldsBecomeNull()
    {
        var c = ComplaintParser.Parse(Line((1, "5"), (4, "HONDA")));

        Assert.NotNull(c);
        Assert.Null(c.Model);
        Assert.Null(c.ModelYear);
        Assert.Null(c.Crash);
        Assert.Null(c.IncidentDate);
        Assert.Null(c.Miles);
        Assert.Null(c.Description);
    }

    [Fact]
    public void UnknownModelYear9999BecomesNull()
    {
        var c = ComplaintParser.Parse(Line((1, "7"), (6, "9999")));

        Assert.NotNull(c);
        Assert.Null(c.ModelYear);
    }

    [Fact]
    public void WrongFieldCountIsRejected()
    {
        Assert.Null(ComplaintParser.Parse("1\t2\t3"));
    }

    [Fact]
    public void NonNumericComplaintIdIsRejected()
    {
        Assert.Null(ComplaintParser.Parse(Line((1, "not-a-number"))));
    }
}
