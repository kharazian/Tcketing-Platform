using System.Security.Claims;

namespace TicketingPlatform.Api.Modules.Notifications;

public static class NotificationsEndpoints
{
    public static IEndpointRouteBuilder MapNotificationsEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/notifications").WithTags("Notifications").RequireAuthorization();

        group.MapGet("", async (
            int? page,
            int? pageSize,
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.Ok(new NotificationPageDto(Array.Empty<NotificationDto>(), page ?? 1, Math.Clamp(pageSize ?? 25, 1, 100), 0));
            }

            return Results.Ok(await notifications.ListForUserAsync(userId.Value, page ?? 1, pageSize ?? 25, cancellationToken));
        });

        group.MapGet("/unread-count", async (
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.Ok(new NotificationUnreadCountDto(0));
            }

            return Results.Ok(await notifications.GetUnreadCountAsync(userId.Value, cancellationToken));
        });

        group.MapGet("/preferences", async (
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.Ok(new NotificationPreferencesDto(true, true, null));
            }

            return Results.Ok(await notifications.GetPreferencesAsync(userId.Value, cancellationToken));
        });

        group.MapPut("/preferences", async (
            UpdateNotificationPreferencesRequest request,
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.NotFound(new NotificationErrorResponse("Current user was not found."));
            }

            var preferences = await notifications.UpdatePreferencesAsync(userId.Value, request, cancellationToken);

            if (preferences is null)
            {
                return Results.NotFound(new NotificationErrorResponse("Current user was not found."));
            }

            return Results.Ok(preferences);
        });

        group.MapPost("/{notificationId:guid}/read", async (
            Guid notificationId,
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.NotFound(new NotificationErrorResponse("Notification was not found."));
            }

            var notification = await notifications.MarkReadAsync(userId.Value, notificationId, cancellationToken);

            if (notification is null)
            {
                return Results.NotFound(new NotificationErrorResponse("Notification was not found."));
            }

            return Results.Ok(notification);
        });

        group.MapPost("/read-all", async (
            NotificationQueryService notifications,
            HttpContext httpContext,
            CancellationToken cancellationToken) =>
        {
            var userId = GetCurrentUserId(httpContext);

            if (userId is null)
            {
                return Results.Ok(new NotificationUnreadCountDto(0));
            }

            return Results.Ok(await notifications.MarkAllReadAsync(userId.Value, cancellationToken));
        });

        return endpoints;
    }

    private static Guid? GetCurrentUserId(HttpContext httpContext)
    {
        var value = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(value, out var userId) ? userId : null;
    }
}
