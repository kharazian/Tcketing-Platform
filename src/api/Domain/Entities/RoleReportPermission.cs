using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class RoleReportPermission : WorkspaceEntity<Guid>
{
    public Guid RoleId { get; set; }

    public Role? Role { get; set; }

    public Guid ReportId { get; set; }

    public ReportDefinition? Report { get; set; }

    public string Action { get; set; } = string.Empty;
}
