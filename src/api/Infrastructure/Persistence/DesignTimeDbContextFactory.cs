using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using TicketingPlatform.Api.Configuration;
namespace TicketingPlatform.Api.Infrastructure.Persistence;

// Migration tooling must not start workers, require a ticket provider, or seed data.
public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<TicketingPlatformDbContext>
{
    public TicketingPlatformDbContext CreateDbContext(string[] args)
    {
        DotEnv.LoadFromNearestFile();
        EnvironmentConfiguration.ApplyDerivedValues();
        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__Postgres")
            ?? throw new InvalidOperationException("Platform PostgreSQL connection is not configured.");
        return new TicketingPlatformDbContext(new DbContextOptionsBuilder<TicketingPlatformDbContext>().UseNpgsql(connection).Options);
    }
}
