namespace TicketingPlatform.Api.Application.DataSources;

// External identifiers remain opaque strings. Never coerce Oracle IDs to platform GUIDs.
public sealed record SourceDescriptor(string Key, string Label, string Provider, bool IsDemo, bool CanWrite);
public sealed record SourcePage<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);
public interface IReadOnlyDataSource<TQuery, TRecord>
{
    SourceDescriptor Descriptor { get; }
    Task<SourcePage<TRecord>> ListAsync(TQuery query, CancellationToken ct);
    Task<TRecord?> FindAsync(string id, CancellationToken ct);
}
