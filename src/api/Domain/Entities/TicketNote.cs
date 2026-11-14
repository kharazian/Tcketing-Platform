using TicketingPlatform.Api.Domain.Common;
namespace TicketingPlatform.Api.Domain.Entities;

// Platform-owned annotation. No foreign key, update, or transaction touches the legacy database.
public sealed class TicketNote : WorkspaceCreationAuditedEntity<Guid>
{
    public string SourceKey { get; set; } = "";
    public string ExternalTicketId { get; set; } = "";
    public string Body { get; set; } = "";
    public string Author { get; set; } = "";
}
