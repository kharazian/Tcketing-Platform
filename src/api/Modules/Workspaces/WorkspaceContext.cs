using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TicketingPlatform.Api.Domain.Common;
using TicketingPlatform.Api.Infrastructure.Persistence;

namespace TicketingPlatform.Api.Modules.Workspaces;

public interface IWorkspaceContext
{
    Guid WorkspaceId { get; }
}

public static class WorkspaceClaims
{
    public const string WorkspaceId = "obp.workspace_id";
}

public sealed class DefaultWorkspaceContext : IWorkspaceContext
{
    public Guid WorkspaceId => WorkspaceDefaults.WorkspaceId;
}

public sealed class BackgroundWorkspaceContext
{
    public Guid? WorkspaceId { get; set; }
}

public sealed class HttpContextWorkspaceContext(
    IHttpContextAccessor httpContextAccessor,
    BackgroundWorkspaceContext? backgroundWorkspace = null) : IWorkspaceContext
{
    public const string ResolvedDomainWorkspaceItemKey = "obp.resolved_domain_workspace";

    public Guid WorkspaceId
    {
        get
        {
            var context = httpContextAccessor.HttpContext;
            if (context is null && backgroundWorkspace?.WorkspaceId is { } workspaceId && workspaceId != Guid.Empty)
            {
                return workspaceId;
            }
            return context?.Items[ResolvedDomainWorkspaceItemKey] is Guid domainWorkspaceId && domainWorkspaceId != Guid.Empty
                ? domainWorkspaceId
                : ResolveWorkspaceId(context?.User);
        }
    }

    public static Guid ResolveWorkspaceId(ClaimsPrincipal? principal)
    {
        var value = principal?.FindFirstValue(WorkspaceClaims.WorkspaceId);
        return Guid.TryParse(value, out var workspaceId) && workspaceId != Guid.Empty
            ? workspaceId
            : WorkspaceDefaults.WorkspaceId;
    }
}

public static class WorkspaceOwnershipGuard
{
    public static void AssignForCreate(IWorkspaceOwned entity, Guid activeWorkspaceId)
    {
        if (entity.WorkspaceId == Guid.Empty)
        {
            entity.WorkspaceId = activeWorkspaceId;
        }

        EnsureActive(entity, activeWorkspaceId);
    }

    public static void EnsureActive(IWorkspaceOwned entity, Guid activeWorkspaceId)
    {
        if (entity.WorkspaceId != activeWorkspaceId)
        {
            throw new InvalidOperationException("Cannot write data outside the active workspace.");
        }
    }
}

public sealed record CurrentWorkspaceDto(
    Guid TenantId,
    string TenantName,
    string TenantSlug,
    Guid WorkspaceId,
    string WorkspaceName,
    string WorkspaceSlug,
    bool IsDefault);

public sealed class WorkspaceContextService(
    TicketingPlatformDbContext dbContext,
    IWorkspaceContext workspaceContext)
{
    public async Task<CurrentWorkspaceDto?> GetCurrentAsync(CancellationToken cancellationToken = default)
    {
        return await dbContext.Workspaces
            .AsNoTracking()
            .Where(workspace =>
                workspace.Id == workspaceContext.WorkspaceId
                && workspace.IsActive
                && workspace.Tenant!.IsActive)
            .Select(workspace => new CurrentWorkspaceDto(
                workspace.TenantId,
                workspace.Tenant!.Name,
                workspace.Tenant.Slug,
                workspace.Id,
                workspace.Name,
                workspace.Slug,
                workspace.IsDefault))
            .SingleOrDefaultAsync(cancellationToken);
    }
}
