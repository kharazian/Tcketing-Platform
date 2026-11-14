using TicketingPlatform.Api.Domain.Common;

namespace TicketingPlatform.Api.Domain.Entities;

public sealed class PasswordResetToken : Entity<Guid>, IHasCreationTime
{
    public Guid UserId { get; set; }

    public User? User { get; set; }

    public string TokenHash { get; set; } = string.Empty;

    public DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? UsedAt { get; set; }

    public string? CreatedIp { get; set; }

    public DateTimeOffset CreatedAt { get; set; }
}
