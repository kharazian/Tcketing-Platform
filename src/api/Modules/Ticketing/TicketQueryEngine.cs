namespace TicketingPlatform.Api.Modules.Ticketing;

public static class TicketQueryEngine
{
    public static readonly string[] Statuses = ["open", "in_progress", "waiting", "resolved", "closed"];
    public static readonly string[] Priorities = ["low", "normal", "high", "urgent"];
    public static readonly string[] Sorts = ["number", "subject", "status", "priority", "requester", "updatedAt", "createdAt"];
    public static void Validate(TicketQuery query)
    {
        if (query.Page < 1 || query.Page > 10000 || query.PageSize < 1 || query.PageSize > 200)
            throw new TicketingValidationException("Page must be 1–10000 and page size 1–200.");
        if (query.Search?.Length > 200) throw new TicketingValidationException("Search is limited to 200 characters.");
        if (query.Status is not null && !Statuses.Contains(query.Status)) throw new TicketingValidationException("Unknown ticket status.");
        if (query.Priority is not null && !Priorities.Contains(query.Priority)) throw new TicketingValidationException("Unknown priority.");
        if (!Sorts.Contains(query.Sort)) throw new TicketingValidationException("Unknown sort field.");
    }
    public static IEnumerable<TicketRecord> Filter(IEnumerable<TicketRecord> rows, TicketQuery query)
    {
        Validate(query);
        if (query.Status is not null) rows = rows.Where(x => x.Status == query.Status);
        if (query.Priority is not null) rows = rows.Where(x => x.Priority == query.Priority);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            rows = rows.Where(x => new[] { x.Number, x.Subject, x.Requester, x.Assignee ?? "", x.Category }
                .Any(v => v.Contains(search, StringComparison.OrdinalIgnoreCase)));
        }
        return rows;
    }
    public static SourcePageResult Page(IEnumerable<TicketRecord> rows, TicketQuery query)
    {
        var filtered = Filter(rows, query).ToArray();
        Func<TicketRecord, IComparable> key = query.Sort switch
        {
            "number" => x => x.Number, "subject" => x => x.Subject, "status" => x => x.Status,
            "priority" => x => Array.IndexOf(Priorities, x.Priority), "requester" => x => x.Requester,
            "createdAt" => x => x.CreatedAt, _ => x => x.UpdatedAt
        };
        var sorted = query.Descending ? filtered.OrderByDescending(key) : filtered.OrderBy(key);
        return new(filtered.Length, sorted.ThenBy(x => x.Id, StringComparer.Ordinal)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).ToArray());
    }
    public static TicketSummary Summarize(IEnumerable<TicketRecord> rows, TicketQuery query, DateTimeOffset now)
    {
        var all = Filter(rows, query).ToArray();
        int Count(string status) => all.Count(x => x.Status == status);
        var trend = Enumerable.Range(0, 7).Select(offset => now.UtcDateTime.Date.AddDays(offset - 6))
            .Select(day => new TicketTrend(day.ToString("yyyy-MM-dd"), all.Count(x => x.CreatedAt.UtcDateTime.Date == day),
                all.Count(x => (x.Status is "resolved" or "closed") && x.UpdatedAt.UtcDateTime.Date == day))).ToArray();
        return new(all.Length, Count("open"), Count("in_progress"), Count("waiting"), Count("resolved") + Count("closed"),
            all.Count(x => x.Status is not ("resolved" or "closed") && x.DueAt < now),
            Statuses.Select(s => new TicketBucket(s, Count(s))).ToArray(),
            Priorities.Select(p => new TicketBucket(p, all.Count(x => x.Priority == p))).ToArray(), trend, now);
    }
    public sealed record SourcePageResult(int Total, IReadOnlyList<TicketRecord> Items);
}
