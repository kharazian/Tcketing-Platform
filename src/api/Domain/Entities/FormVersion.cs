using System.Text.Json;
using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class FormVersion : WorkspaceCreationAuditedEntity<Guid>
{
    public Guid FormId { get; set; }

    public FormDefinition? Form { get; set; }

    public int VersionNumber { get; set; }

    public JsonDocument SchemaJson { get; set; } = null!;

    public JsonDocument? LayoutJson { get; set; }

    public JsonDocument? ValidationJson { get; set; }

    public Guid? PublishedById { get; set; }

    public DateTimeOffset? PublishedAt { get; set; }
}
