using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TicketingPlatform.Api.Application.Common;
using TicketingPlatform.Api.Application.DataSources;
using TicketingPlatform.Api.Infrastructure.DataSources;
using TicketingPlatform.Api.Infrastructure.Persistence;
using TicketingPlatform.Api.Modules.Identity;
using TicketingPlatform.Api.Modules.Ticketing;

internal static class TicketingFoundationChecks
{
    public static async Task RunAsync()
    {
        var source = new DemoTicketSource(TimeProvider.System);
        var first = await source.ListAsync(new TicketQuery(PageSize: 5), default);
        var second = await source.ListAsync(new TicketQuery(Page: 2, PageSize: 5), default);
        Check(first.Total == 48 && first.Items.Count == 5, "Paging must preserve total source count.");
        Check(!first.Items.Select(x => x.Id).Intersect(second.Items.Select(x => x.Id)).Any(), "Stable pages must not overlap.");
        var filtered = await source.ListAsync(new TicketQuery(Status: "open", Priority: "urgent"), default);
        Check(filtered.Items.All(x => x.Status == "open" && x.Priority == "urgent"), "Filters must compose.");
        var summary = await source.SummarizeAsync(new TicketQuery(PageSize: 1), default);
        Check(summary.Total == 48 && summary.ByStatus.Sum(x => x.Count) == 48 && summary.ByPriority.Sum(x => x.Count) == 48, "Aggregates must ignore list pagination.");
        Check(summary.Trend.Count == 7, "Trend must include seven UTC dates.");
        var search = await source.ListAsync(new TicketQuery(Search: "vpn"), default);
        Check(search.Total > 0 && search.Items.All(x => x.Subject.Contains("VPN", StringComparison.OrdinalIgnoreCase)), "Search must be case insensitive.");
        Check(await source.FindAsync("not-a-record", default) is null, "Missing records must not fabricate details.");
        Check(source.Descriptor.IsDemo && !source.Descriptor.CanWrite, "Demo source must disclose provenance and forbid writes.");
        foreach (var invalid in new[] { new TicketQuery(Page: 0), new TicketQuery(PageSize: 201), new TicketQuery(Sort: "subject;DROP TABLE users"), new TicketQuery(Status: "invalid"), new TicketQuery(Search: new string('x', 201)) })
        {
            try { TicketQueryEngine.Validate(invalid); throw new Exception("Invalid query was accepted."); }
            catch (TicketingValidationException) { }
        }
        Check(TicketingService.CsvCell("=HYPERLINK(\"x\")").StartsWith("\"'="), "CSV formula input must be neutralized.");
        Check(TicketingService.CsvCell("value,with\"quote") == "\"value,with\"\"quote\"", "CSV cells must quote delimiters and double quotes.");
        Check(TicketingService.CsvCell("\t=1+1").StartsWith("\"'"), "CSV tab prefixes must be neutralized.");
        var options = new DbContextOptionsBuilder<TicketingPlatformDbContext>().UseNpgsql("Host=127.0.0.1;Database=never_connect;Username=unused;Password=unused").Options;
        await using var db = new TicketingPlatformDbContext(options);
        var trap = new TrapSource(); var service = new TicketingService(trap, new PermissionService(db, new AccessPolicyEvaluator(db)), db, TimeProvider.System);
        var denied = new ClaimsPrincipal(new ClaimsIdentity());
        foreach (var operation in new Func<Task>[] {
            async () => { await service.ListAsync(denied,new TicketQuery(),default); },
            async () => { await service.SummaryAsync(denied,new TicketQuery(),default); },
            async () => { await service.FindAsync(denied,"legacy-1",default); },
            async () => { await service.SourceAsync(denied,default); },
            async () => { await service.NotesAsync(denied,"legacy-1",default); },
            async () => { await service.AddNoteAsync(denied,"legacy-1","note",default); },
            async () => { await service.ExportAsync(denied,new TicketQuery(),default); }
        })
        {
            try { await operation(); throw new Exception("Unpermitted application operation succeeded."); }
            catch (ApplicationAccessDeniedException) { }
        }
        Check(trap.Calls == 0, "Unauthorized callers must be rejected before source reads, including indirect service calls.");
        Console.WriteLine("Ticketing foundation checks passed: query validation, paging, aggregation, provenance, CSV safety, and authorization on all seven service entry points.");
    }
    private static void Check(bool value, string message) { if (!value) throw new Exception(message); }
    private sealed class TrapSource : ITicketSource
    {
        public int Calls;
        public SourceDescriptor Descriptor { get { Calls++; throw new Exception("Source metadata must not be read."); } }
        public Task<SourcePage<TicketRecord>> ListAsync(TicketQuery query, CancellationToken ct) { Calls++; throw new Exception("Must not query source."); }
        public Task<TicketRecord?> FindAsync(string id, CancellationToken ct) { Calls++; throw new Exception("Must not query source."); }
        public Task<TicketSummary> SummarizeAsync(TicketQuery query, CancellationToken ct) { Calls++; throw new Exception("Must not query source."); }
    }
}
