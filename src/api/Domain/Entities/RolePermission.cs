using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class RolePermission : WorkspaceEntity<Guid>
{
    public Guid RoleId { get; set; }

    public Role? Role { get; set; }

    public string Permission { get; set; } = string.Empty;
}
