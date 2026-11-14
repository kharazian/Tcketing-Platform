using TicketingPlatform.Api.Application.DataSources;
namespace TicketingPlatform.Api.Modules.Ticketing;

public static class TicketPermissions
{
    public const string View = "tickets.view";
    public const string Export = "tickets.export";
    public const string Annotate = "tickets.annotate";
}
public sealed record TicketRecord(string Id, string Number, string Subject, string Description,
    string Status, string Priority, string Requester, string? Assignee, string Category,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, DateTimeOffset? DueAt);
public sealed record TicketQuery(int Page = 1, int PageSize = 20, string? Search = null,
    string? Status = null, string? Priority = null, string Sort = "updatedAt", bool Descending = true);
public sealed record TicketBucket(string Key, int Count);
public sealed record TicketTrend(string Date, int Created, int Resolved);
public sealed record TicketSummary(int Total, int Open, int InProgress, int Waiting, int Resolved,
    int Overdue, IReadOnlyList<TicketBucket> ByStatus, IReadOnlyList<TicketBucket> ByPriority,
    IReadOnlyList<TicketTrend> Trend, DateTimeOffset AsOf);
public sealed record TicketListResponse(SourcePage<TicketRecord> Data, SourceDescriptor Source);
public interface ITicketSource : IReadOnlyDataSource<TicketQuery, TicketRecord>
{
    Task<TicketSummary> SummarizeAsync(TicketQuery query, CancellationToken ct);
}
public sealed class TicketingValidationException(string message) : Exception(message);
public sealed record TicketNoteDto(Guid Id, string Body, string Author, DateTimeOffset CreatedAt);
public sealed record CreateTicketNoteRequest(string Body);
