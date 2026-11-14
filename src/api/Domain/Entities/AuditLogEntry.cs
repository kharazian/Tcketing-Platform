using System.Text.Json;
using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class AuditLogEntry : WorkspaceEntity<Guid>, IHasCreationTime
{
    public string EntityType { get; set; } = string.Empty;

    public Guid EntityId { get; set; }

    public string Action { get; set; } = string.Empty;

    public Guid? UserId { get; set; }

    public User? User { get; set; }

    public JsonDocument? BeforeJson { get; set; }

    public JsonDocument? AfterJson { get; set; }

    public JsonDocument? MetadataJson { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
