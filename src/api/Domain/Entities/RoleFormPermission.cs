using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class RoleFormPermission : WorkspaceEntity<Guid>
{
    public Guid RoleId { get; set; }

    public Role? Role { get; set; }

    public Guid FormId { get; set; }

    public FormDefinition? Form { get; set; }

    public string Action { get; set; } = string.Empty;

    public string Scope { get; set; } = "all";
}
