using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class RoleFieldPermission : WorkspaceEntity<Guid>
{
    public Guid RoleId { get; set; }

    public Role? Role { get; set; }

    public Guid FormId { get; set; }

    public FormDefinition? Form { get; set; }

    public string FieldId { get; set; } = string.Empty;

    public string Access { get; set; } = string.Empty;
}
