using System.Security.Claims;
using TicketingPlatform.Api.Modules.Identity;
namespace TicketingPlatform.Api.Application.Common;

// Small inheritance boundary for all application entry points (HTTP, jobs, or another service).
public abstract class AuthorizedApplicationService(PermissionService permissions)
{
    protected async Task RequireAsync(ClaimsPrincipal principal, string permission, CancellationToken ct)
    {
        if (!await permissions.CanAsync(principal, permission, ct)) throw new ApplicationAccessDeniedException();
    }
}
public sealed class ApplicationAccessDeniedException : Exception;
