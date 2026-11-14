using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class NotificationPreference : Entity<Guid>
{
    public Guid UserId { get; set; }

    public User? User { get; set; }

    public bool InAppEnabled { get; set; } = true;

    public bool ShowUnreadBadge { get; set; } = true;

    public DateTimeOffset UpdatedAt { get; set; }
}
