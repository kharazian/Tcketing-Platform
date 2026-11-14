using TicketingPlatform.Api.Application.DataSources;
using TicketingPlatform.Api.Modules.Ticketing;
namespace TicketingPlatform.Api.Infrastructure.DataSources;

public sealed class DemoTicketSource(TimeProvider clock) : ITicketSource
{
    public SourceDescriptor Descriptor { get; } = new("demo-ticketing", "Demonstration data", "Demo", true, false);
    private readonly DateTimeOffset origin = clock.GetUtcNow();
    private IReadOnlyList<TicketRecord> Rows => Enumerable.Range(1, 48).Select(i =>
    {
        string[] subjects = ["VPN connection unavailable", "Access to shared reports", "Printer requires maintenance", "Email delivery delayed", "New laptop setup", "Application login issue", "Update workstation software", "Restore a deleted file", "Warehouse scanner disconnected", "Add a reporting account", "Network intermittent in office", "Review purchase approval access"];
        string[] people = ["Alex Morgan", "Sam Taylor", "Jordan Lee", "Casey Wilson", "Jamie Chen", "Robin Patel"];
        string[] categories = ["Network", "Access", "Hardware", "Email", "Workstation", "Applications"];
        var created = origin.AddDays(-(i % 18)).AddHours(-(i % 8));
        var updated = created.AddHours(i % 5);
        return new TicketRecord($"legacy-{i}", $"INC-{10400 + i}", subjects[(i - 1) % subjects.Length],
            $"Sample request for {subjects[(i - 1) % subjects.Length].ToLowerInvariant()}. This is demonstration content, not a connected legacy record.",
            TicketQueryEngine.Statuses[i % 5], TicketQueryEngine.Priorities[i % 4], people[i % 6],
            i % 4 == 0 ? null : people[(i + 2) % 6], categories[i % 6], created, updated, created.AddDays(3));
    }).ToArray();
    public Task<SourcePage<TicketRecord>> ListAsync(TicketQuery query, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested(); var page = TicketQueryEngine.Page(Rows, query);
        return Task.FromResult(new SourcePage<TicketRecord>(page.Items, page.Total, query.Page, query.PageSize));
    }
    public Task<TicketRecord?> FindAsync(string id, CancellationToken ct)
    { ct.ThrowIfCancellationRequested(); return Task.FromResult(Rows.FirstOrDefault(x => x.Id == id)); }
    public Task<TicketSummary> SummarizeAsync(TicketQuery query, CancellationToken ct)
    { ct.ThrowIfCancellationRequested(); return Task.FromResult(TicketQueryEngine.Summarize(Rows, query, clock.GetUtcNow())); }
}
