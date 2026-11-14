using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TicketingPlatform.Api.Domain.Common;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Modules.Workspaces;

namespace TicketingPlatform.Api.Infrastructure.Persistence;

public sealed class TicketingPlatformDbContext : DbContext
{
    private readonly IWorkspaceContext _workspaceContext;

    public TicketingPlatformDbContext(DbContextOptions<TicketingPlatformDbContext> options)
        : this(options, new DefaultWorkspaceContext())
    {
    }

    public TicketingPlatformDbContext(
        DbContextOptions<TicketingPlatformDbContext> options,
        IWorkspaceContext workspaceContext)
        : base(options)
    {
        _workspaceContext = workspaceContext;
    }

    public Guid ActiveWorkspaceId => _workspaceContext.WorkspaceId;

    public DbSet<TicketNote> TicketNotes => Set<TicketNote>();

    public DbSet<Tenant> Tenants => Set<Tenant>();

    public DbSet<Workspace> Workspaces => Set<Workspace>();

    public DbSet<WorkspaceMembership> WorkspaceMemberships => Set<WorkspaceMembership>();

    public DbSet<WorkspaceBranding> WorkspaceBrandings => Set<WorkspaceBranding>();

    public DbSet<WorkspaceLocalization> WorkspaceLocalizations => Set<WorkspaceLocalization>();

    public DbSet<UserLocalizationPreference> UserLocalizationPreferences => Set<UserLocalizationPreference>();

    public DbSet<WorkspaceCustomDomain> WorkspaceCustomDomains => Set<WorkspaceCustomDomain>();

    public DbSet<SsoProvider> SsoProviders => Set<SsoProvider>();

    public DbSet<ExternalIdentity> ExternalIdentities => Set<ExternalIdentity>();

    public DbSet<AccessPolicy> AccessPolicies => Set<AccessPolicy>();

    public DbSet<RetentionPolicy> RetentionPolicies => Set<RetentionPolicy>();

    public DbSet<LegalHold> LegalHolds => Set<LegalHold>();

    public DbSet<AdministrativeBackup> AdministrativeBackups => Set<AdministrativeBackup>();

    public DbSet<RestorePlan> RestorePlans => Set<RestorePlan>();

    public DbSet<User> Users => Set<User>();

    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();

    public DbSet<Role> Roles => Set<Role>();

    public DbSet<UserRole> UserRoles => Set<UserRole>();

    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();

    public DbSet<RoleFormPermission> RoleFormPermissions => Set<RoleFormPermission>();

    public DbSet<Group> Groups => Set<Group>();

    public DbSet<UserGroup> UserGroups => Set<UserGroup>();

    public DbSet<RoleReportPermission> RoleReportPermissions => Set<RoleReportPermission>();

    public DbSet<RoleFieldPermission> RoleFieldPermissions => Set<RoleFieldPermission>();

    public DbSet<Department> Departments => Set<Department>();

    public DbSet<UserDepartment> UserDepartments => Set<UserDepartment>();

    public DbSet<FormDefinition> Forms => Set<FormDefinition>();

    public DbSet<FormVersion> FormVersions => Set<FormVersion>();
    public DbSet<FormAutonumberSequence> FormAutonumberSequences => Set<FormAutonumberSequence>();
    public DbSet<FileAttachment> FileAttachments => Set<FileAttachment>();
    public DbSet<RecordRelationship> RecordRelationships => Set<RecordRelationship>();

    public DbSet<FormRecord> Records => Set<FormRecord>();

    public DbSet<ReportDefinition> Reports => Set<ReportDefinition>();

    public DbSet<DashboardDefinition> Dashboards => Set<DashboardDefinition>();
    public DbSet<DashboardRevision> DashboardRevisions => Set<DashboardRevision>();

    public DbSet<TriggerDefinition> Triggers => Set<TriggerDefinition>();

    public DbSet<TriggerExecutionLog> TriggerLogs => Set<TriggerExecutionLog>();

    public DbSet<TriggerEventOutboxMessage> TriggerEventOutbox => Set<TriggerEventOutboxMessage>();

    public DbSet<WorkflowDefinition> Workflows => Set<WorkflowDefinition>();

    public DbSet<WorkflowDefinitionVersion> WorkflowVersions => Set<WorkflowDefinitionVersion>();

    public DbSet<WorkflowHistoryEntry> WorkflowHistory => Set<WorkflowHistoryEntry>();

    public DbSet<WorkflowApprovalTask> WorkflowApprovalTasks => Set<WorkflowApprovalTask>();

    public DbSet<PrintTemplate> PrintTemplates => Set<PrintTemplate>();

    public DbSet<PrintTemplateVersion> PrintTemplateVersions => Set<PrintTemplateVersion>();

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<NotificationPreference> NotificationPreferences => Set<NotificationPreference>();

    public DbSet<IntegrationApiKey> IntegrationApiKeys => Set<IntegrationApiKey>();

    public DbSet<IntegrationConnector> IntegrationConnectors => Set<IntegrationConnector>();

    public DbSet<IntegrationLogEntry> IntegrationLogs => Set<IntegrationLogEntry>();

    public DbSet<IncomingWebhookListener> IncomingWebhookListeners => Set<IncomingWebhookListener>();

    public DbSet<RecordImportJob> RecordImportJobs => Set<RecordImportJob>();

    public DbSet<RecordImportJobRow> RecordImportJobRows => Set<RecordImportJobRow>();

    public DbSet<ExternalExportJob> ExternalExportJobs => Set<ExternalExportJob>();

    public DbSet<ProcessingJobDefinition> ProcessingJobDefinitions => Set<ProcessingJobDefinition>();

    public DbSet<ProcessingJobRun> ProcessingJobRuns => Set<ProcessingJobRun>();

    public DbSet<ProcessingOperationalLog> ProcessingOperationalLogs => Set<ProcessingOperationalLog>();

    public DbSet<AuditLogEntry> AuditLogs => Set<AuditLogEntry>();

    public override int SaveChanges()
    {
        ApplyEntityConventions();
        return base.SaveChanges();
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        ApplyEntityConventions();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        ApplyEntityConventions();
        return base.SaveChangesAsync(cancellationToken);
    }

    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        ApplyEntityConventions();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<TicketNote>(entity =>
        {
            entity.ToTable("ticket_notes");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.SourceKey).HasMaxLength(120).IsRequired();
            entity.Property(x => x.ExternalTicketId).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Body).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.Author).HasMaxLength(200).IsRequired();
            entity.HasIndex(x => new { x.WorkspaceId, x.SourceKey, x.ExternalTicketId, x.CreatedAt });
        });
        base.OnModelCreating(modelBuilder);

        ConfigureUsers(modelBuilder);
        ConfigureTenantsAndWorkspaces(modelBuilder);
        ConfigureWorkspaceMemberships(modelBuilder);
        ConfigureWorkspaceBranding(modelBuilder);
        ConfigureLocalization(modelBuilder);
        ConfigureCustomDomains(modelBuilder);
        ConfigureSso(modelBuilder);
        ConfigureAccessPolicies(modelBuilder);
        ConfigureRetention(modelBuilder);
        ConfigureAdministrativeBackups(modelBuilder);
        ConfigureGroups(modelBuilder);
        ConfigureForms(modelBuilder);
        ConfigureRecords(modelBuilder);
        ConfigureReports(modelBuilder);
        ConfigureDashboards(modelBuilder);
        ConfigureTriggers(modelBuilder);
        ConfigureWorkflows(modelBuilder);
        ConfigurePrinting(modelBuilder);
        ConfigureNotifications(modelBuilder);
        ConfigureNotificationPreferences(modelBuilder);
        ConfigureIntegrations(modelBuilder);
        ConfigureProcessingJobs(modelBuilder);
        ConfigureAuditLogs(modelBuilder);
        ConfigureWorkspaceOwnership(modelBuilder);
    }

    private void ApplyEntityConventions()
    {
        var now = DateTimeOffset.UtcNow;

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State is not (EntityState.Added or EntityState.Modified or EntityState.Deleted))
            {
                continue;
            }

            if (entry.Entity is Entity<Guid> entity && entity.Id == Guid.Empty)
            {
                entity.Id = Guid.NewGuid();
            }

            ApplyWorkspaceConvention(entry);

            ApplyAuditConventions(entry, now);
            ApplyConcurrencyConvention(entry);
        }
    }

    private void ApplyWorkspaceConvention(EntityEntry entry)
    {
        if (entry.Entity is not IWorkspaceOwned workspaceOwned)
        {
            return;
        }

        if (entry.State == EntityState.Added)
        {
            WorkspaceOwnershipGuard.AssignForCreate(workspaceOwned, ActiveWorkspaceId);
        }

        if (entry.State is EntityState.Modified or EntityState.Deleted)
        {
            WorkspaceOwnershipGuard.EnsureActive(workspaceOwned, ActiveWorkspaceId);

            if (entry.State == EntityState.Modified
                && entry.Property(nameof(IWorkspaceOwned.WorkspaceId)).OriginalValue is Guid originalWorkspaceId
                && originalWorkspaceId != workspaceOwned.WorkspaceId)
            {
                throw new InvalidOperationException("Workspace ownership cannot be changed.");
            }
        }
    }

    private static void ConfigureTenantsAndWorkspaces(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Tenant>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "tenants");
            entity.HasIndex(tenant => tenant.Slug).IsUnique();
            entity.HasIndex(tenant => tenant.IsActive);
            entity.Property(tenant => tenant.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(tenant => tenant.Slug).HasColumnName("slug").HasMaxLength(120).IsRequired();
            entity.Property(tenant => tenant.IsActive).HasColumnName("is_active").HasDefaultValue(true);
        });

        modelBuilder.Entity<Workspace>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "workspaces");
            entity.HasIndex(workspace => new { workspace.TenantId, workspace.Slug }).IsUnique();
            entity.HasIndex(workspace => workspace.TenantId)
                .IsUnique()
                .HasFilter("\"is_default\" = TRUE");
            entity.HasIndex(workspace => workspace.IsActive);
            entity.Property(workspace => workspace.TenantId).HasColumnName("tenant_id").HasColumnType("uuid").IsRequired();
            entity.Property(workspace => workspace.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(workspace => workspace.Slug).HasColumnName("slug").HasMaxLength(120).IsRequired();
            entity.Property(workspace => workspace.IsDefault).HasColumnName("is_default").HasDefaultValue(false);
            entity.Property(workspace => workspace.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity
                .HasOne(workspace => workspace.Tenant)
                .WithMany(tenant => tenant.Workspaces)
                .HasForeignKey(workspace => workspace.TenantId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    private void ConfigureWorkspaceOwnership(ModelBuilder modelBuilder)
    {
        var workspaceOwnedTypes = modelBuilder.Model
            .GetEntityTypes()
            .Where(entityType => typeof(IWorkspaceOwned).IsAssignableFrom(entityType.ClrType))
            .ToArray();

        foreach (var entityType in workspaceOwnedTypes)
        {
            var entity = modelBuilder.Entity(entityType.ClrType);
            entity.Property<Guid>(nameof(IWorkspaceOwned.WorkspaceId))
                .HasColumnName("workspace_id")
                .IsRequired();
            entity.HasIndex(nameof(IWorkspaceOwned.WorkspaceId));
            entity
                .HasOne(typeof(Workspace))
                .WithMany()
                .HasForeignKey(nameof(IWorkspaceOwned.WorkspaceId))
                .OnDelete(DeleteBehavior.Restrict);

            var parameter = Expression.Parameter(entityType.ClrType, "entity");
            var workspaceId = Expression.Property(parameter, nameof(IWorkspaceOwned.WorkspaceId));
            var activeWorkspaceId = Expression.Property(Expression.Constant(this), nameof(ActiveWorkspaceId));
            entity.HasQueryFilter(Expression.Lambda(Expression.Equal(workspaceId, activeWorkspaceId), parameter));
        }
    }

    private static void ConfigureWorkspaceMemberships(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WorkspaceMembership>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "workspace_memberships");
            entity.HasIndex(membership => new { membership.WorkspaceId, membership.UserId }).IsUnique();
            entity.HasIndex(membership => new { membership.WorkspaceId, membership.Status });
            entity.HasIndex(membership => new { membership.UserId, membership.Status });
            entity.HasIndex(membership => membership.UserId)
                .IsUnique()
                .HasFilter("\"is_default\" = TRUE AND \"status\" = 'active'");
            entity.Property(membership => membership.WorkspaceId).HasColumnName("workspace_id").HasColumnType("uuid").IsRequired();
            entity.Property(membership => membership.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(membership => membership.Role).HasColumnName("role").HasMaxLength(40).IsRequired();
            entity.Property(membership => membership.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(membership => membership.IsDefault).HasColumnName("is_default").HasDefaultValue(false);
            entity.Property(membership => membership.InvitedById).HasColumnName("invited_by_id").HasColumnType("uuid");
            entity.Property(membership => membership.InvitedAt).HasColumnName("invited_at").IsRequired();
            entity.Property(membership => membership.ActivatedAt).HasColumnName("activated_at");
            entity.Property(membership => membership.SuspendedAt).HasColumnName("suspended_at");
            entity
                .HasOne(membership => membership.Workspace)
                .WithMany(workspace => workspace.Memberships)
                .HasForeignKey(membership => membership.WorkspaceId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(membership => membership.User)
                .WithMany(user => user.WorkspaceMemberships)
                .HasForeignKey(membership => membership.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(membership => membership.InvitedBy)
                .WithMany()
                .HasForeignKey(membership => membership.InvitedById)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }

    private static void ConfigureWorkspaceBranding(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WorkspaceBranding>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "workspace_branding");
            entity.HasIndex(branding => branding.WorkspaceId).IsUnique();
            entity.Property(branding => branding.AppName).HasColumnName("app_name").HasMaxLength(120).IsRequired();
            entity.Property(branding => branding.LogoText).HasColumnName("logo_text").HasMaxLength(8).IsRequired();
            entity.Property(branding => branding.LogoDataUrl).HasColumnName("logo_data_url").HasColumnType("text");
            entity.Property(branding => branding.PrimaryColor).HasColumnName("primary_color").HasMaxLength(7).IsRequired();
            entity.Property(branding => branding.LoginMessage).HasColumnName("login_message").HasMaxLength(240);
        });
    }

    private static void ConfigureLocalization(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WorkspaceLocalization>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "workspace_localizations");
            entity.HasIndex(item => item.WorkspaceId).IsUnique();
            entity.Property(item => item.DefaultLocale).HasColumnName("default_locale").HasMaxLength(35).IsRequired();
            entity.Property(item => item.DefaultTimeZone).HasColumnName("default_time_zone").HasMaxLength(120).IsRequired();
            entity.Property(item => item.FirstDayOfWeek).HasColumnName("first_day_of_week").IsRequired();
        });
        modelBuilder.Entity<UserLocalizationPreference>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "user_localization_preferences");
            entity.HasIndex(item => new { item.WorkspaceId, item.UserId }).IsUnique();
            entity.Property(item => item.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.Locale).HasColumnName("locale").HasMaxLength(35);
            entity.Property(item => item.TimeZone).HasColumnName("time_zone").HasMaxLength(120);
            entity.HasOne(item => item.User).WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureCustomDomains(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WorkspaceCustomDomain>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "workspace_custom_domains");
            entity.HasIndex(item => item.Hostname).IsUnique();
            entity.HasIndex(item => new { item.WorkspaceId, item.Status, item.IsEnabled });
            entity.Property(item => item.Hostname).HasColumnName("hostname").HasMaxLength(253).IsRequired();
            entity.Property(item => item.Status).HasColumnName("status").HasMaxLength(32).IsRequired();
            entity.Property(item => item.VerificationToken).HasColumnName("verification_token").HasMaxLength(100).IsRequired();
            entity.Property(item => item.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false);
            entity.Property(item => item.VerifiedAt).HasColumnName("verified_at");
            entity.Property(item => item.LastCheckedAt).HasColumnName("last_checked_at");
            entity.Property(item => item.LastFailure).HasColumnName("last_failure").HasMaxLength(500);
        });
    }

    private static void ConfigureSso(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<SsoProvider>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "sso_providers");
            entity.HasIndex(provider => new { provider.WorkspaceId, provider.ProviderKey }).IsUnique();
            entity.Property(provider => provider.ProviderKey).HasColumnName("provider_key").HasMaxLength(80).IsRequired();
            entity.Property(provider => provider.DisplayName).HasColumnName("display_name").HasMaxLength(120).IsRequired();
            entity.Property(provider => provider.Issuer).HasColumnName("issuer").HasMaxLength(500).IsRequired();
            entity.Property(provider => provider.ClientId).HasColumnName("client_id").HasMaxLength(300).IsRequired();
            entity.Property(provider => provider.ClientSecretConfigurationKey).HasColumnName("client_secret_configuration_key").HasMaxLength(200).IsRequired();
            entity.Property(provider => provider.CallbackUrl).HasColumnName("callback_url").HasMaxLength(500).IsRequired();
            entity.Property(provider => provider.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false);
        });

        modelBuilder.Entity<ExternalIdentity>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "external_identities");
            entity.HasIndex(identity => new { identity.WorkspaceId, identity.ProviderId, identity.Subject }).IsUnique();
            entity.HasIndex(identity => new { identity.WorkspaceId, identity.ProviderId, identity.UserId }).IsUnique();
            entity.Property(identity => identity.ProviderId).HasColumnName("provider_id").HasColumnType("uuid").IsRequired();
            entity.Property(identity => identity.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(identity => identity.Subject).HasColumnName("subject").HasMaxLength(300).IsRequired();
            entity.Property(identity => identity.EmailAtLink).HasColumnName("email_at_link").HasMaxLength(320).IsRequired();
            entity.Property(identity => identity.LastSignedInAt).HasColumnName("last_signed_in_at").IsRequired();
            entity.HasOne(identity => identity.Provider)
                .WithMany(provider => provider.ExternalIdentities)
                .HasForeignKey(identity => identity.ProviderId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(identity => identity.User)
                .WithMany(user => user.ExternalIdentities)
                .HasForeignKey(identity => identity.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureAccessPolicies(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AccessPolicy>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "access_policies");
            entity.HasIndex(policy => new { policy.WorkspaceId, policy.IsEnabled, policy.ResourceType, policy.Action });
            entity.HasIndex(policy => new { policy.WorkspaceId, policy.ResourceType, policy.ResourceId });
            entity.Property(policy => policy.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
            entity.Property(policy => policy.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(policy => policy.ResourceType).HasColumnName("resource_type").HasMaxLength(40).IsRequired();
            entity.Property(policy => policy.ResourceId).HasColumnName("resource_id").HasColumnType("uuid");
            entity.Property(policy => policy.Action).HasColumnName("action").HasMaxLength(120).IsRequired();
            entity.Property(policy => policy.ConditionsJson).HasColumnName("conditions_json").HasColumnType("jsonb").IsRequired();
            entity.Property(policy => policy.Priority).HasColumnName("priority").HasDefaultValue(0);
            entity.Property(policy => policy.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false);
        });
    }

    private static void ConfigureRetention(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<RetentionPolicy>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "retention_policies");
            entity.HasIndex(policy => new { policy.WorkspaceId, policy.IsEnabled, policy.ResourceType });
            entity.Property(policy => policy.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
            entity.Property(policy => policy.ResourceType).HasColumnName("resource_type").HasMaxLength(40).IsRequired();
            entity.Property(policy => policy.FormId).HasColumnName("form_id").HasColumnType("uuid");
            entity.Property(policy => policy.RetentionDays).HasColumnName("retention_days").IsRequired();
            entity.Property(policy => policy.Priority).HasColumnName("priority").HasDefaultValue(0);
            entity.Property(policy => policy.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false);
        });
        modelBuilder.Entity<LegalHold>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "legal_holds");
            entity.HasIndex(hold => new { hold.WorkspaceId, hold.ResourceType, hold.EntityId, hold.ReleasedAt });
            entity.Property(hold => hold.ResourceType).HasColumnName("resource_type").HasMaxLength(40).IsRequired();
            entity.Property(hold => hold.EntityId).HasColumnName("entity_id").HasColumnType("uuid").IsRequired();
            entity.Property(hold => hold.Reason).HasColumnName("reason").HasMaxLength(1000).IsRequired();
            entity.Property(hold => hold.PlacedAt).HasColumnName("placed_at").IsRequired();
            entity.Property(hold => hold.PlacedById).HasColumnName("placed_by_id").HasColumnType("uuid");
            entity.Property(hold => hold.ReleasedAt).HasColumnName("released_at");
            entity.Property(hold => hold.ReleasedById).HasColumnName("released_by_id").HasColumnType("uuid");
            entity.Property(hold => hold.ReleaseReason).HasColumnName("release_reason").HasMaxLength(1000);
        });
    }

    private static void ConfigureAdministrativeBackups(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AdministrativeBackup>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "administrative_backups");
            entity.HasIndex(backup => new { backup.WorkspaceId, backup.CreatedAt });
            entity.Property(backup => backup.Scope).HasColumnName("scope").HasMaxLength(40).IsRequired();
            entity.Property(backup => backup.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(backup => backup.FileName).HasColumnName("file_name").HasMaxLength(240).IsRequired();
            entity.Property(backup => backup.ContentType).HasColumnName("content_type").HasMaxLength(120).IsRequired();
            entity.Property(backup => backup.SizeBytes).HasColumnName("size_bytes").IsRequired();
            entity.Property(backup => backup.Sha256).HasColumnName("sha256").HasMaxLength(64).IsRequired();
            entity.Property(backup => backup.ManifestJson).HasColumnName("manifest_json").HasColumnType("jsonb").IsRequired();
            entity.Property(backup => backup.ArtifactContent).HasColumnName("artifact_content").HasColumnType("text").IsRequired();
            entity.Property(backup => backup.CompletedAt).HasColumnName("completed_at").IsRequired();
        });
        modelBuilder.Entity<RestorePlan>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "restore_plans");
            entity.HasIndex(plan => new { plan.WorkspaceId, plan.BackupId, plan.PlannedAt });
            entity.Property(plan => plan.BackupId).HasColumnName("backup_id").HasColumnType("uuid").IsRequired();
            entity.Property(plan => plan.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(plan => plan.ValidationJson).HasColumnName("validation_json").HasColumnType("jsonb").IsRequired();
            entity.Property(plan => plan.PlannedAt).HasColumnName("planned_at").IsRequired();
            entity.Property(plan => plan.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
            entity.HasOne(plan => plan.Backup).WithMany().HasForeignKey(plan => plan.BackupId).OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ApplyAuditConventions(EntityEntry entry, DateTimeOffset now)
    {
        if (entry.State == EntityState.Added && entry.Entity is IHasCreationTime creationTimed)
        {
            creationTimed.CreatedAt = now;
        }

        if (entry.State == EntityState.Modified && entry.Entity is IModificationAudited modificationAudited)
        {
            modificationAudited.UpdatedAt = now;
        }

        if (entry.State == EntityState.Deleted && entry.Entity is IDeletionAudited deletionAudited)
        {
            entry.State = EntityState.Modified;
            deletionAudited.IsDeleted = true;
            deletionAudited.DeletedAt = now;

            if (entry.Entity is IModificationAudited deletedModificationAudited)
            {
                deletedModificationAudited.UpdatedAt = now;
            }
        }
    }

    private static void ApplyConcurrencyConvention(EntityEntry entry)
    {
        if (entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted
            && entry.Entity is IHasConcurrencyStamp concurrencyStamped)
        {
            concurrencyStamped.ConcurrencyStamp = Guid.NewGuid().ToString("N");
        }
    }

    private static void ConfigureUsers(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "users");
            entity.HasIndex(user => user.Email).IsUnique();
            entity.HasIndex(user => new { user.ExternalProvider, user.ExternalUserId });
            entity.Property(user => user.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(user => user.Email).HasColumnName("email").HasMaxLength(320).IsRequired();
            entity.Property(user => user.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity.Property(user => user.ExternalProvider).HasColumnName("external_provider").HasMaxLength(80);
            entity.Property(user => user.ExternalUserId).HasColumnName("external_user_id").HasMaxLength(256);
            entity.Property(user => user.PasswordHash).HasColumnName("password_hash").HasMaxLength(512);
            entity.Property(user => user.PasswordUpdatedAt).HasColumnName("password_updated_at");
        });

        modelBuilder.Entity<PasswordResetToken>(entity =>
        {
            entity.ToTable("password_reset_tokens");
            entity.HasKey(token => token.Id);
            entity.HasIndex(token => token.TokenHash).IsUnique();
            entity.HasIndex(token => token.UserId);
            entity.HasIndex(token => token.ExpiresAt);
            entity.Property(token => token.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(token => token.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(token => token.TokenHash).HasColumnName("token_hash").HasMaxLength(128).IsRequired();
            entity.Property(token => token.ExpiresAt).HasColumnName("expires_at").IsRequired();
            entity.Property(token => token.UsedAt).HasColumnName("used_at");
            entity.Property(token => token.CreatedIp).HasColumnName("created_ip").HasMaxLength(80);
            entity.Property(token => token.CreatedAt).HasColumnName("created_at").IsRequired();
            entity
                .HasOne(token => token.User)
                .WithMany()
                .HasForeignKey(token => token.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Role>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "roles");
            entity.HasIndex(role => new { role.WorkspaceId, role.Name }).IsUnique();
            entity.Property(role => role.Name).HasColumnName("name").HasMaxLength(80).IsRequired();
            entity.Property(role => role.Description).HasColumnName("description").HasMaxLength(500);
            entity.Property(role => role.IsActive).HasColumnName("is_active").HasDefaultValue(true);
        });

        modelBuilder.Entity<UserRole>(entity =>
        {
            entity.ToTable("user_roles");
            entity.HasKey(userRole => new { userRole.UserId, userRole.RoleId });
            entity.Property(userRole => userRole.UserId).HasColumnName("user_id").HasColumnType("uuid");
            entity.Property(userRole => userRole.RoleId).HasColumnName("role_id").HasColumnType("uuid");
            entity
                .HasOne(userRole => userRole.User)
                .WithMany(user => user.Roles)
                .HasForeignKey(userRole => userRole.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(userRole => userRole.Role)
                .WithMany(role => role.Users)
                .HasForeignKey(userRole => userRole.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.ToTable("role_permissions");
            entity.HasKey(rolePermission => rolePermission.Id);
            entity.HasIndex(rolePermission => rolePermission.RoleId);
            entity.HasIndex(rolePermission => new { rolePermission.RoleId, rolePermission.Permission }).IsUnique();
            entity.Property(rolePermission => rolePermission.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(rolePermission => rolePermission.RoleId).HasColumnName("role_id").HasColumnType("uuid").IsRequired();
            entity.Property(rolePermission => rolePermission.Permission).HasColumnName("permission").HasMaxLength(160).IsRequired();
            entity
                .HasOne(rolePermission => rolePermission.Role)
                .WithMany(role => role.Permissions)
                .HasForeignKey(rolePermission => rolePermission.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RoleFormPermission>(entity =>
        {
            entity.ToTable("role_form_permissions");
            entity.HasKey(roleFormPermission => roleFormPermission.Id);
            entity.HasIndex(roleFormPermission => roleFormPermission.RoleId);
            entity.HasIndex(roleFormPermission => roleFormPermission.FormId);
            entity.HasIndex(roleFormPermission => new { roleFormPermission.RoleId, roleFormPermission.FormId, roleFormPermission.Action }).IsUnique();
            entity.Property(roleFormPermission => roleFormPermission.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(roleFormPermission => roleFormPermission.RoleId).HasColumnName("role_id").HasColumnType("uuid").IsRequired();
            entity.Property(roleFormPermission => roleFormPermission.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(roleFormPermission => roleFormPermission.Action).HasColumnName("action").HasMaxLength(40).IsRequired();
            entity.Property(roleFormPermission => roleFormPermission.Scope).HasColumnName("scope").HasMaxLength(40).HasDefaultValue("all").IsRequired();
            entity
                .HasOne(roleFormPermission => roleFormPermission.Role)
                .WithMany(role => role.FormPermissions)
                .HasForeignKey(roleFormPermission => roleFormPermission.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(roleFormPermission => roleFormPermission.Form)
                .WithMany()
                .HasForeignKey(roleFormPermission => roleFormPermission.FormId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Department>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "departments");
            entity.HasIndex(department => department.ParentDepartmentId);
            entity.HasIndex(department => department.ManagerUserId);
            entity.Property(department => department.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(department => department.ParentDepartmentId).HasColumnName("parent_department_id").HasColumnType("uuid");
            entity.Property(department => department.ManagerUserId).HasColumnName("manager_user_id").HasColumnType("uuid");
            entity.Property(department => department.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity
                .HasOne(department => department.ParentDepartment)
                .WithMany(department => department.ChildDepartments)
                .HasForeignKey(department => department.ParentDepartmentId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(department => department.ManagerUser)
                .WithMany()
                .HasForeignKey(department => department.ManagerUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<UserDepartment>(entity =>
        {
            entity.ToTable("user_departments");
            entity.HasKey(userDepartment => new { userDepartment.UserId, userDepartment.DepartmentId });
            entity.Property(userDepartment => userDepartment.UserId).HasColumnName("user_id").HasColumnType("uuid");
            entity.Property(userDepartment => userDepartment.DepartmentId).HasColumnName("department_id").HasColumnType("uuid");
            entity.Property(userDepartment => userDepartment.IsPrimary).HasColumnName("is_primary");
            entity
                .HasOne(userDepartment => userDepartment.User)
                .WithMany(user => user.Departments)
                .HasForeignKey(userDepartment => userDepartment.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(userDepartment => userDepartment.Department)
                .WithMany(department => department.Users)
                .HasForeignKey(userDepartment => userDepartment.DepartmentId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureGroups(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Group>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "groups");
            entity.HasIndex(group => new { group.WorkspaceId, group.Name }).IsUnique();
            entity.Property(group => group.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(group => group.Description).HasColumnName("description").HasMaxLength(500);
            entity.Property(group => group.IsActive).HasColumnName("is_active").HasDefaultValue(true);
        });

        modelBuilder.Entity<UserGroup>(entity =>
        {
            entity.ToTable("user_groups");
            entity.HasKey(userGroup => userGroup.Id);
            entity.HasIndex(userGroup => userGroup.UserId);
            entity.HasIndex(userGroup => userGroup.GroupId);
            entity.HasIndex(userGroup => new { userGroup.UserId, userGroup.GroupId }).IsUnique();
            entity.Property(userGroup => userGroup.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(userGroup => userGroup.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(userGroup => userGroup.GroupId).HasColumnName("group_id").HasColumnType("uuid").IsRequired();
            entity
                .HasOne(userGroup => userGroup.User)
                .WithMany(user => user.Groups)
                .HasForeignKey(userGroup => userGroup.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(userGroup => userGroup.Group)
                .WithMany(group => group.Users)
                .HasForeignKey(userGroup => userGroup.GroupId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RoleReportPermission>(entity =>
        {
            entity.ToTable("role_report_permissions");
            entity.HasKey(permission => permission.Id);
            entity.HasIndex(permission => permission.RoleId);
            entity.HasIndex(permission => permission.ReportId);
            entity.HasIndex(permission => new { permission.RoleId, permission.ReportId, permission.Action }).IsUnique();
            entity.Property(permission => permission.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(permission => permission.RoleId).HasColumnName("role_id").HasColumnType("uuid").IsRequired();
            entity.Property(permission => permission.ReportId).HasColumnName("report_id").HasColumnType("uuid").IsRequired();
            entity.Property(permission => permission.Action).HasColumnName("action").HasMaxLength(40).IsRequired();
            entity
                .HasOne(permission => permission.Role)
                .WithMany(role => role.ReportPermissions)
                .HasForeignKey(permission => permission.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(permission => permission.Report)
                .WithMany()
                .HasForeignKey(permission => permission.ReportId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RoleFieldPermission>(entity =>
        {
            entity.ToTable("role_field_permissions");
            entity.HasKey(permission => permission.Id);
            entity.HasIndex(permission => permission.RoleId);
            entity.HasIndex(permission => permission.FormId);
            entity.HasIndex(permission => new { permission.RoleId, permission.FormId, permission.FieldId }).IsUnique();
            entity.Property(permission => permission.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(permission => permission.RoleId).HasColumnName("role_id").HasColumnType("uuid").IsRequired();
            entity.Property(permission => permission.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(permission => permission.FieldId).HasColumnName("field_id").HasMaxLength(120).IsRequired();
            entity.Property(permission => permission.Access).HasColumnName("access").HasMaxLength(40).IsRequired();
            entity
                .HasOne(permission => permission.Role)
                .WithMany(role => role.FieldPermissions)
                .HasForeignKey(permission => permission.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(permission => permission.Form)
                .WithMany()
                .HasForeignKey(permission => permission.FormId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureForms(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<FormDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "forms");
            entity.HasIndex(form => form.Status);
            entity.HasIndex(form => form.CreatedById);
            entity.Property(form => form.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(form => form.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(form => form.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(form => form.CurrentVersionId).HasColumnName("current_version_id").HasColumnType("uuid");
            entity.Property(form => form.DraftSchemaJson).HasColumnName("draft_schema_json").HasColumnType("jsonb");
            entity
                .HasOne(form => form.CurrentVersion)
                .WithMany()
                .HasForeignKey(form => form.CurrentVersionId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<FormVersion>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "form_versions");
            entity.HasIndex(version => new { version.FormId, version.VersionNumber }).IsUnique();
            entity.Property(version => version.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(version => version.VersionNumber).HasColumnName("version_number").IsRequired();
            entity.Property(version => version.SchemaJson).HasColumnName("schema_json").HasColumnType("jsonb").IsRequired();
            entity.Property(version => version.LayoutJson).HasColumnName("layout_json").HasColumnType("jsonb");
            entity.Property(version => version.ValidationJson).HasColumnName("validation_json").HasColumnType("jsonb");
            entity.Property(version => version.PublishedById).HasColumnName("published_by_id").HasColumnType("uuid");
            entity.Property(version => version.PublishedAt).HasColumnName("published_at");
            entity
                .HasOne(version => version.Form)
                .WithMany(form => form.Versions)
                .HasForeignKey(version => version.FormId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FormAutonumberSequence>(entity =>
        {
            entity.ToTable("form_autonumber_sequences");
            entity.HasKey(sequence => sequence.Id);
            entity.HasIndex(sequence => new { sequence.WorkspaceId, sequence.FormId, sequence.FieldId }).IsUnique();
            entity.Property(sequence => sequence.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(sequence => sequence.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(sequence => sequence.FieldId).HasColumnName("field_id").HasMaxLength(120).IsRequired();
            entity.Property(sequence => sequence.NextValue).HasColumnName("next_value").IsRequired();
            entity.Property(sequence => sequence.CreatedAt).HasColumnName("created_at").IsRequired();
            entity.Property(sequence => sequence.UpdatedAt).HasColumnName("updated_at").IsRequired();
            entity.HasOne(sequence => sequence.Form).WithMany().HasForeignKey(sequence => sequence.FormId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<FileAttachment>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "file_attachments");
            entity.HasIndex(item => new { item.FormId, item.FieldId, item.Status });
            entity.HasIndex(item => item.FormVersionId);
            entity.HasIndex(item => item.RecordId);
            entity.HasIndex(item => new { item.UploadedById, item.Status, item.CreatedAt });
            entity.Property(item => item.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.FormVersionId).HasColumnName("form_version_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.RecordId).HasColumnName("record_id").HasColumnType("uuid");
            entity.Property(item => item.UploadedById).HasColumnName("uploaded_by_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.FieldId).HasColumnName("field_id").HasMaxLength(120).IsRequired();
            entity.Property(item => item.FileName).HasColumnName("file_name").HasMaxLength(180).IsRequired();
            entity.Property(item => item.ContentType).HasColumnName("content_type").HasMaxLength(120).IsRequired();
            entity.Property(item => item.SizeBytes).HasColumnName("size_bytes").IsRequired();
            entity.Property(item => item.Sha256).HasColumnName("sha256").HasMaxLength(64).IsRequired();
            entity.Property(item => item.StorageProvider).HasColumnName("storage_provider").HasMaxLength(40).IsRequired();
            entity.Property(item => item.StorageKey).HasColumnName("storage_key").HasMaxLength(160).IsRequired();
            entity.Property(item => item.Content).HasColumnName("content").HasColumnType("bytea").IsRequired();
            entity.Property(item => item.ScanStatus).HasColumnName("scan_status").HasMaxLength(40).IsRequired();
            entity.Property(item => item.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(item => item.AttachedAt).HasColumnName("attached_at");
            entity.Property(item => item.RemovedAt).HasColumnName("removed_at");
            entity.HasOne(item => item.Form).WithMany().HasForeignKey(item => item.FormId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.FormVersion).WithMany().HasForeignKey(item => item.FormVersionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.Record).WithMany().HasForeignKey(item => item.RecordId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.UploadedBy).WithMany().HasForeignKey(item => item.UploadedById).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<RecordRelationship>(entity =>
        {
            ConfigureAuditedEntity(entity, "record_relationships");
            entity.HasIndex(item => new { item.WorkspaceId, item.SourceRecordId, item.SourceFieldId }).IsUnique();
            entity.HasIndex(item => new { item.TargetRecordId, item.SourceRecordId });
            entity.HasIndex(item => item.SourceFormId);
            entity.HasIndex(item => item.SourceFormVersionId);
            entity.HasIndex(item => item.TargetFormId);
            entity.Property(item => item.SourceFormId).HasColumnName("source_form_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.SourceFormVersionId).HasColumnName("source_form_version_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.SourceRecordId).HasColumnName("source_record_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.SourceFieldId).HasColumnName("source_field_id").HasMaxLength(120).IsRequired();
            entity.Property(item => item.TargetFormId).HasColumnName("target_form_id").HasColumnType("uuid").IsRequired();
            entity.Property(item => item.TargetRecordId).HasColumnName("target_record_id").HasColumnType("uuid").IsRequired();
            entity.HasOne(item => item.SourceForm).WithMany().HasForeignKey(item => item.SourceFormId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.SourceFormVersion).WithMany().HasForeignKey(item => item.SourceFormVersionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.SourceRecord).WithMany().HasForeignKey(item => item.SourceRecordId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.TargetForm).WithMany().HasForeignKey(item => item.TargetFormId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(item => item.TargetRecord).WithMany().HasForeignKey(item => item.TargetRecordId).OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ConfigureRecords(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<FormRecord>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "records");
            entity.HasIndex(record => record.FormId);
            entity.HasIndex(record => record.FormVersionId);
            entity.HasIndex(record => record.Status);
            entity.HasIndex(record => record.OwnerId);
            entity.HasIndex(record => record.DepartmentId);
            entity.HasIndex(record => record.AssignedToUserId);
            entity.HasIndex(record => record.AssignedGroupId);
            entity.HasIndex(record => record.WorkflowDefinitionId);
            entity.HasIndex(record => record.WorkflowDefinitionVersionId);
            entity.HasIndex(record => record.WorkflowStateKey);
            entity.HasIndex(record => record.CreatedById);
            entity.HasIndex(record => record.CreatedAt);
            entity.Property(record => record.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(record => record.FormVersionId).HasColumnName("form_version_id").HasColumnType("uuid").IsRequired();
            entity.Property(record => record.Status).HasColumnName("status").HasMaxLength(80).IsRequired();
            entity.Property(record => record.OwnerId).HasColumnName("owner_id").HasColumnType("uuid");
            entity.Property(record => record.DepartmentId).HasColumnName("department_id").HasColumnType("uuid");
            entity.Property(record => record.AssignedToUserId).HasColumnName("assigned_to_user_id").HasColumnType("uuid");
            entity.Property(record => record.AssignedGroupId).HasColumnName("assigned_group_id").HasColumnType("uuid");
            entity.Property(record => record.WorkflowDefinitionId).HasColumnName("workflow_definition_id").HasColumnType("uuid");
            entity.Property(record => record.WorkflowDefinitionVersionId).HasColumnName("workflow_definition_version_id").HasColumnType("uuid");
            entity.Property(record => record.WorkflowStateKey).HasColumnName("workflow_state_key").HasMaxLength(80);
            entity.Property(record => record.ValuesJson).HasColumnName("values_json").HasColumnType("jsonb").IsRequired();
            entity
                .HasOne(record => record.Form)
                .WithMany()
                .HasForeignKey(record => record.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(record => record.FormVersion)
                .WithMany()
                .HasForeignKey(record => record.FormVersionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(record => record.Owner)
                .WithMany()
                .HasForeignKey(record => record.OwnerId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(record => record.Department)
                .WithMany()
                .HasForeignKey(record => record.DepartmentId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(record => record.AssignedToUser)
                .WithMany()
                .HasForeignKey(record => record.AssignedToUserId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(record => record.AssignedGroup)
                .WithMany()
                .HasForeignKey(record => record.AssignedGroupId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(record => record.WorkflowDefinition)
                .WithMany()
                .HasForeignKey(record => record.WorkflowDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(record => record.WorkflowDefinitionVersion)
                .WithMany()
                .HasForeignKey(record => record.WorkflowDefinitionVersionId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ConfigureReports(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ReportDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "reports");
            entity.HasIndex(report => report.FormId);
            entity.HasIndex(report => report.Type);
            entity.HasIndex(report => report.CreatedById);
            entity.Property(report => report.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(report => report.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(report => report.Type).HasColumnName("type").HasMaxLength(40).IsRequired();
            entity.Property(report => report.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity
                .HasOne(report => report.Form)
                .WithMany()
                .HasForeignKey(report => report.FormId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ConfigureDashboards(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<DashboardDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "dashboards");
            entity.HasIndex(dashboard => dashboard.CreatedById);
            entity.HasIndex(dashboard => dashboard.Name);
            entity.HasIndex(dashboard => new { dashboard.WorkspaceId, dashboard.Slug }).IsUnique();
            entity.HasIndex(dashboard => new { dashboard.WorkspaceId, dashboard.PublishedSlug }).IsUnique();
            entity.HasIndex(dashboard => new { dashboard.WorkspaceId, dashboard.Status, dashboard.ShowInNavigation });
            entity.Property(dashboard => dashboard.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(dashboard => dashboard.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(dashboard => dashboard.Status).HasColumnName("status").HasMaxLength(20).HasDefaultValue("draft").IsRequired();
            entity.Property(dashboard => dashboard.Slug).HasColumnName("slug").HasMaxLength(100);
            entity.Property(dashboard => dashboard.ShowInNavigation).HasColumnName("show_in_navigation").HasDefaultValue(false);
            entity.Property(dashboard => dashboard.MenuLabel).HasColumnName("menu_label").HasMaxLength(100);
            entity.Property(dashboard => dashboard.MenuIcon).HasColumnName("menu_icon").HasMaxLength(50);
            entity.Property(dashboard => dashboard.MenuOrder).HasColumnName("menu_order").HasDefaultValue(0);
            entity.Property(dashboard => dashboard.ViewPermission).HasColumnName("view_permission").HasMaxLength(120);
            entity.Property(dashboard => dashboard.PublishedAt).HasColumnName("published_at");
            entity.Property(dashboard => dashboard.PublishedById).HasColumnName("published_by_id").HasColumnType("uuid");
            entity.Property(dashboard => dashboard.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(dashboard => dashboard.LayoutJson).HasColumnName("layout_json").HasColumnType("jsonb").IsRequired();
            entity.Property(dashboard => dashboard.PublishedSnapshotJson).HasColumnName("published_snapshot_json").HasColumnType("jsonb");
            entity.Property(dashboard => dashboard.PublishedSlug).HasColumnName("published_slug").HasMaxLength(100);
            entity.Property(dashboard => dashboard.PublishedShowInNavigation).HasColumnName("published_show_in_navigation").HasDefaultValue(false);
            entity.Property(dashboard => dashboard.PublishedMenuLabel).HasColumnName("published_menu_label").HasMaxLength(100);
            entity.Property(dashboard => dashboard.PublishedMenuIcon).HasColumnName("published_menu_icon").HasMaxLength(50);
            entity.Property(dashboard => dashboard.PublishedMenuOrder).HasColumnName("published_menu_order").HasDefaultValue(0);
            entity.Property(dashboard => dashboard.PublishedViewPermission).HasColumnName("published_view_permission").HasMaxLength(120);
        });

        modelBuilder.Entity<DashboardRevision>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "dashboard_revisions");
            entity.HasIndex(revision => new { revision.WorkspaceId, revision.DashboardId, revision.RevisionNumber }).IsUnique();
            entity.Property(revision => revision.DashboardId).HasColumnName("dashboard_id").HasColumnType("uuid").IsRequired();
            entity.Property(revision => revision.RevisionNumber).HasColumnName("revision_number").IsRequired();
            entity.Property(revision => revision.Reason).HasColumnName("reason").HasMaxLength(30).IsRequired();
            entity.Property(revision => revision.SnapshotJson).HasColumnName("snapshot_json").HasColumnType("jsonb").IsRequired();
            entity.HasOne(revision => revision.Dashboard).WithMany().HasForeignKey(revision => revision.DashboardId).OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureTriggers(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<TriggerDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "triggers");
            entity.HasIndex(trigger => trigger.FormId);
            entity.HasIndex(trigger => trigger.EventName);
            entity.HasIndex(trigger => trigger.IsEnabled);
            entity.HasIndex(trigger => trigger.ScheduleNextRunAt);
            entity.Property(trigger => trigger.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(trigger => trigger.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(trigger => trigger.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(trigger => trigger.EventName).HasColumnName("event_name").HasMaxLength(80).IsRequired();
            entity.Property(trigger => trigger.ConditionsJson).HasColumnName("conditions_json").HasColumnType("jsonb").IsRequired();
            entity.Property(trigger => trigger.ActionsJson).HasColumnName("actions_json").HasColumnType("jsonb").IsRequired();
            entity.Property(trigger => trigger.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(true);
            entity.Property(trigger => trigger.AutoRetryEnabled).HasColumnName("auto_retry_enabled").HasDefaultValue(true);
            entity.Property(trigger => trigger.AutoRetryMaxAttempts).HasColumnName("auto_retry_max_attempts").HasDefaultValue(3);
            entity.Property(trigger => trigger.AutoRetryDelaySeconds).HasColumnName("auto_retry_delay_seconds").HasDefaultValue(60);
            entity.Property(trigger => trigger.ScheduleJson).HasColumnName("schedule_json").HasColumnType("jsonb");
            entity.Property(trigger => trigger.ScheduleNextRunAt).HasColumnName("schedule_next_run_at");
            entity.Property(trigger => trigger.ScheduleLastRunAt).HasColumnName("schedule_last_run_at");
            entity.Property(trigger => trigger.ScheduleLockedAt).HasColumnName("schedule_locked_at");
            entity
                .HasOne(trigger => trigger.Form)
                .WithMany()
                .HasForeignKey(trigger => trigger.FormId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<TriggerExecutionLog>(entity =>
        {
            entity.ToTable("trigger_logs");
            entity.HasKey(log => log.Id);
            entity.HasIndex(log => log.TriggerId);
            entity.HasIndex(log => log.FormId);
            entity.HasIndex(log => log.EventName);
            entity.HasIndex(log => new { log.EntityType, log.EntityId });
            entity.HasIndex(log => log.CreatedAt);
            entity.HasIndex(log => log.AutoRetryNextAttemptAt);
            entity.Property(log => log.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(log => log.TriggerId).HasColumnName("trigger_id").HasColumnType("uuid").IsRequired();
            entity.Property(log => log.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(log => log.EventName).HasColumnName("event_name").HasMaxLength(80).IsRequired();
            entity.Property(log => log.EntityType).HasColumnName("entity_type").HasMaxLength(80).IsRequired();
            entity.Property(log => log.EntityId).HasColumnName("entity_id").HasColumnType("uuid").IsRequired();
            entity.Property(log => log.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(log => log.InputJson).HasColumnName("input_json").HasColumnType("jsonb").IsRequired();
            entity.Property(log => log.ResultJson).HasColumnName("result_json").HasColumnType("jsonb");
            entity.Property(log => log.ErrorMessage).HasColumnName("error_message").HasMaxLength(2000);
            entity.Property(log => log.StartedAt).HasColumnName("started_at").IsRequired();
            entity.Property(log => log.CompletedAt).HasColumnName("completed_at");
            entity.Property(log => log.AutoRetryAttemptCount).HasColumnName("auto_retry_attempt_count").HasDefaultValue(0);
            entity.Property(log => log.AutoRetryMaxAttempts).HasColumnName("auto_retry_max_attempts").HasDefaultValue(3);
            entity.Property(log => log.AutoRetryNextAttemptAt).HasColumnName("auto_retry_next_attempt_at");
            entity.Property(log => log.AutoRetryLockedAt).HasColumnName("auto_retry_locked_at");
            entity.Property(log => log.AutoRetryCompletedAt).HasColumnName("auto_retry_completed_at");
            entity.Property(log => log.AutoRetryExhaustedAt).HasColumnName("auto_retry_exhausted_at");
            entity.Property(log => log.AutoRetryDisabledAt).HasColumnName("auto_retry_disabled_at");
            entity.Property(log => log.CreatedAt).HasColumnName("created_at").IsRequired();
            entity
                .HasOne(log => log.Trigger)
                .WithMany()
                .HasForeignKey(log => log.TriggerId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(log => log.Form)
                .WithMany()
                .HasForeignKey(log => log.FormId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<TriggerEventOutboxMessage>(entity =>
        {
            entity.ToTable("trigger_event_outbox");
            entity.HasKey(message => message.Id);
            entity.HasIndex(message => new { message.Status, message.NextAttemptAt });
            entity.HasIndex(message => message.LockedAt);
            entity.HasIndex(message => message.FormId);
            entity.HasIndex(message => message.RecordId);
            entity.Property(message => message.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(message => message.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(message => message.RecordId).HasColumnName("record_id").HasColumnType("uuid").IsRequired();
            entity.Property(message => message.EventName).HasColumnName("event_name").HasMaxLength(80).IsRequired();
            entity.Property(message => message.PayloadJson).HasColumnName("payload_json").HasColumnType("jsonb").IsRequired();
            entity.Property(message => message.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(message => message.AttemptCount).HasColumnName("attempt_count").HasDefaultValue(0);
            entity.Property(message => message.MaxAttempts).HasColumnName("max_attempts").HasDefaultValue(5);
            entity.Property(message => message.NextAttemptAt).HasColumnName("next_attempt_at").IsRequired();
            entity.Property(message => message.LockedAt).HasColumnName("locked_at");
            entity.Property(message => message.ClaimId).HasColumnName("claim_id").HasColumnType("uuid");
            entity.Property(message => message.CompletedAt).HasColumnName("completed_at");
            entity.Property(message => message.DeadLetteredAt).HasColumnName("dead_lettered_at");
            entity.Property(message => message.ErrorMessage).HasColumnName("error_message").HasMaxLength(2000);
            entity.Property(message => message.CreatedAt).HasColumnName("created_at").IsRequired();
            entity
                .HasOne<FormDefinition>()
                .WithMany()
                .HasForeignKey(message => message.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<FormRecord>()
                .WithMany()
                .HasForeignKey(message => message.RecordId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ConfigureNotifications(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Notification>(entity =>
        {
            entity.ToTable("notifications");
            entity.HasKey(notification => notification.Id);
            entity.HasIndex(notification => notification.UserId);
            entity.HasIndex(notification => notification.ReadAt);
            entity.HasIndex(notification => notification.CreatedAt);
            entity.HasIndex(notification => new { notification.SourceType, notification.SourceId });
            entity.HasIndex(notification => new { notification.WorkspaceId, notification.UserId, notification.DeduplicationKey })
                .IsUnique()
                .HasFilter("\"deduplication_key\" IS NOT NULL");
            entity.Property(notification => notification.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(notification => notification.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(notification => notification.Title).HasColumnName("title").HasMaxLength(200).IsRequired();
            entity.Property(notification => notification.Body).HasColumnName("body").HasMaxLength(2000).IsRequired();
            entity.Property(notification => notification.SourceType).HasColumnName("source_type").HasMaxLength(80).IsRequired();
            entity.Property(notification => notification.SourceId).HasColumnName("source_id").HasColumnType("uuid");
            entity.Property(notification => notification.TriggerId).HasColumnName("trigger_id").HasColumnType("uuid");
            entity.Property(notification => notification.TriggerLogId).HasColumnName("trigger_log_id").HasColumnType("uuid");
            entity.Property(notification => notification.ActionId).HasColumnName("action_id").HasMaxLength(120);
            entity.Property(notification => notification.DeduplicationKey).HasColumnName("deduplication_key").HasMaxLength(64);
            entity.Property(notification => notification.MetadataJson).HasColumnName("metadata_json").HasColumnType("jsonb");
            entity.Property(notification => notification.ReadAt).HasColumnName("read_at");
            entity.Property(notification => notification.CreatedAt).HasColumnName("created_at").IsRequired();
            entity
                .HasOne(notification => notification.User)
                .WithMany()
                .HasForeignKey(notification => notification.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureWorkflows(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<WorkflowDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "workflow_definitions");
            entity.HasIndex(workflow => workflow.FormId);
            entity.HasIndex(workflow => workflow.Status);
            entity.HasIndex(workflow => workflow.IsEnabled);
            entity.Property(workflow => workflow.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(workflow => workflow.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(workflow => workflow.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(workflow => workflow.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(workflow => workflow.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(true);
            entity.Property(workflow => workflow.HasUnpublishedChanges).HasColumnName("has_unpublished_changes").HasDefaultValue(false);
            entity.Property(workflow => workflow.CurrentVersionId).HasColumnName("current_version_id").HasColumnType("uuid");
            entity.Property(workflow => workflow.DraftConfigJson).HasColumnName("draft_config_json").HasColumnType("jsonb").IsRequired();
            entity
                .HasOne(workflow => workflow.Form)
                .WithMany()
                .HasForeignKey(workflow => workflow.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(workflow => workflow.CurrentVersion)
                .WithMany()
                .HasForeignKey(workflow => workflow.CurrentVersionId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<WorkflowDefinitionVersion>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "workflow_definition_versions");
            entity.HasIndex(version => version.WorkflowDefinitionId);
            entity.HasIndex(version => new { version.WorkflowDefinitionId, version.VersionNumber }).IsUnique();
            entity.Property(version => version.WorkflowDefinitionId).HasColumnName("workflow_definition_id").HasColumnType("uuid").IsRequired();
            entity.Property(version => version.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(version => version.VersionNumber).HasColumnName("version_number").IsRequired();
            entity.Property(version => version.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(version => version.PublishedById).HasColumnName("published_by_id").HasColumnType("uuid");
            entity.Property(version => version.PublishedAt).HasColumnName("published_at");
            entity
                .HasOne(version => version.WorkflowDefinition)
                .WithMany(workflow => workflow.Versions)
                .HasForeignKey(version => version.WorkflowDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(version => version.Form)
                .WithMany()
                .HasForeignKey(version => version.FormId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WorkflowHistoryEntry>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "workflow_history");
            entity.HasIndex(history => history.WorkflowDefinitionId);
            entity.HasIndex(history => history.WorkflowDefinitionVersionId);
            entity.HasIndex(history => history.RecordId);
            entity.HasIndex(history => history.CreatedAt);
            entity.Property(history => history.WorkflowDefinitionId).HasColumnName("workflow_definition_id").HasColumnType("uuid").IsRequired();
            entity.Property(history => history.WorkflowDefinitionVersionId).HasColumnName("workflow_definition_version_id").HasColumnType("uuid").IsRequired();
            entity.Property(history => history.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(history => history.RecordId).HasColumnName("record_id").HasColumnType("uuid").IsRequired();
            entity.Property(history => history.FromStateKey).HasColumnName("from_state_key").HasMaxLength(80);
            entity.Property(history => history.ToStateKey).HasColumnName("to_state_key").HasMaxLength(80).IsRequired();
            entity.Property(history => history.TransitionKey).HasColumnName("transition_key").HasMaxLength(80);
            entity.Property(history => history.Action).HasColumnName("action").HasMaxLength(80).IsRequired();
            entity.Property(history => history.ActorUserId).HasColumnName("actor_user_id").HasColumnType("uuid");
            entity.Property(history => history.MetadataJson).HasColumnName("metadata_json").HasColumnType("jsonb");
            entity
                .HasOne(history => history.WorkflowDefinition)
                .WithMany()
                .HasForeignKey(history => history.WorkflowDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(history => history.WorkflowDefinitionVersion)
                .WithMany()
                .HasForeignKey(history => history.WorkflowDefinitionVersionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(history => history.Form)
                .WithMany()
                .HasForeignKey(history => history.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(history => history.Record)
                .WithMany()
                .HasForeignKey(history => history.RecordId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WorkflowApprovalTask>(entity =>
        {
            ConfigureAuditedEntity(entity, "workflow_approval_tasks");
            entity.HasIndex(task => task.ApprovalGroupId);
            entity.HasIndex(task => new { task.AssignedToUserId, task.Status });
            entity.HasIndex(task => new { task.RecordId, task.TransitionKey, task.Status });
            entity.HasIndex(task => task.WorkflowDefinitionId);
            entity.HasIndex(task => task.WorkflowDefinitionVersionId);
            entity.HasIndex(task => task.FormId);
            entity.Property(task => task.ApprovalGroupId).HasColumnName("approval_group_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.WorkflowDefinitionId).HasColumnName("workflow_definition_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.WorkflowDefinitionVersionId).HasColumnName("workflow_definition_version_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.RecordId).HasColumnName("record_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.ApprovalStepKey).HasColumnName("approval_step_key").HasMaxLength(80).IsRequired();
            entity.Property(task => task.ApprovalStepName).HasColumnName("approval_step_name").HasMaxLength(200).IsRequired();
            entity.Property(task => task.Mode).HasColumnName("mode").HasMaxLength(40).IsRequired();
            entity.Property(task => task.TransitionKey).HasColumnName("transition_key").HasMaxLength(80).IsRequired();
            entity.Property(task => task.TransitionName).HasColumnName("transition_name").HasMaxLength(200).IsRequired();
            entity.Property(task => task.FromStateKey).HasColumnName("from_state_key").HasMaxLength(80).IsRequired();
            entity.Property(task => task.ToStateKey).HasColumnName("to_state_key").HasMaxLength(80).IsRequired();
            entity.Property(task => task.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(task => task.AssignedToUserId).HasColumnName("assigned_to_user_id").HasColumnType("uuid").IsRequired();
            entity.Property(task => task.RequestedById).HasColumnName("requested_by_id").HasColumnType("uuid");
            entity.Property(task => task.RespondedById).HasColumnName("responded_by_id").HasColumnType("uuid");
            entity.Property(task => task.RespondedAt).HasColumnName("responded_at");
            entity.Property(task => task.Comment).HasColumnName("comment").HasMaxLength(1000);
            entity
                .HasOne(task => task.WorkflowDefinition)
                .WithMany()
                .HasForeignKey(task => task.WorkflowDefinitionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(task => task.WorkflowDefinitionVersion)
                .WithMany()
                .HasForeignKey(task => task.WorkflowDefinitionVersionId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(task => task.Form)
                .WithMany()
                .HasForeignKey(task => task.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(task => task.Record)
                .WithMany()
                .HasForeignKey(task => task.RecordId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(task => task.AssignedToUser)
                .WithMany()
                .HasForeignKey(task => task.AssignedToUserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(task => task.RequestedBy)
                .WithMany()
                .HasForeignKey(task => task.RequestedById)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(task => task.RespondedBy)
                .WithMany()
                .HasForeignKey(task => task.RespondedById)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }

    private static void ConfigureNotificationPreferences(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<NotificationPreference>(entity =>
        {
            entity.ToTable("notification_preferences");
            entity.HasKey(preference => preference.Id);
            entity.HasIndex(preference => preference.UserId).IsUnique();
            entity.HasIndex(preference => preference.UpdatedAt);
            entity.Property(preference => preference.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(preference => preference.UserId).HasColumnName("user_id").HasColumnType("uuid").IsRequired();
            entity.Property(preference => preference.InAppEnabled).HasColumnName("in_app_enabled").IsRequired();
            entity.Property(preference => preference.ShowUnreadBadge).HasColumnName("show_unread_badge").IsRequired();
            entity.Property(preference => preference.UpdatedAt).HasColumnName("updated_at").IsRequired();
            entity
                .HasOne(preference => preference.User)
                .WithMany()
                .HasForeignKey(preference => preference.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }

    private static void ConfigureIntegrations(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<IntegrationApiKey>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "integration_api_keys");
            entity.HasIndex(apiKey => apiKey.IntegrationKey);
            entity.HasIndex(apiKey => apiKey.KeyPrefix).IsUnique();
            entity.HasIndex(apiKey => apiKey.KeyHash).IsUnique();
            entity.HasIndex(apiKey => apiKey.IsActive);
            entity.HasIndex(apiKey => apiKey.LastUsedAt);
            entity.HasIndex(apiKey => apiKey.RevokedAt);
            entity.HasIndex(apiKey => apiKey.CreatedById);
            entity.Property(apiKey => apiKey.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(apiKey => apiKey.IntegrationKey).HasColumnName("integration_key").HasMaxLength(120).IsRequired();
            entity.Property(apiKey => apiKey.KeyPrefix).HasColumnName("key_prefix").HasMaxLength(80).IsRequired();
            entity.Property(apiKey => apiKey.KeyHash).HasColumnName("key_hash").HasMaxLength(128).IsRequired();
            entity.Property(apiKey => apiKey.ScopesJson).HasColumnName("scopes_json").HasColumnType("jsonb").IsRequired();
            entity.Property(apiKey => apiKey.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity.Property(apiKey => apiKey.LastUsedAt).HasColumnName("last_used_at");
            entity.Property(apiKey => apiKey.LastUsedIp).HasColumnName("last_used_ip").HasMaxLength(80);
            entity.Property(apiKey => apiKey.LastUsedUserAgent).HasColumnName("last_used_user_agent").HasMaxLength(500);
            entity.Property(apiKey => apiKey.RevokedAt).HasColumnName("revoked_at");
            entity.Property(apiKey => apiKey.RevokedById).HasColumnName("revoked_by_id").HasColumnType("uuid");
            entity
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(apiKey => apiKey.CreatedById)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(apiKey => apiKey.RevokedBy)
                .WithMany()
                .HasForeignKey(apiKey => apiKey.RevokedById)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<IntegrationConnector>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "integration_connectors");
            entity.HasIndex(connector => new { connector.WorkspaceId, connector.ConnectorKey }).IsUnique();
            entity.HasIndex(connector => connector.Type);
            entity.HasIndex(connector => connector.IsActive);
            entity.Property(connector => connector.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
            entity.Property(connector => connector.ConnectorKey).HasColumnName("connector_key").HasMaxLength(120).IsRequired();
            entity.Property(connector => connector.Type).HasColumnName("type").HasMaxLength(40).IsRequired();
            entity.Property(connector => connector.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(connector => connector.SecretMetadataJson).HasColumnName("secret_metadata_json").HasColumnType("jsonb").IsRequired();
            entity.Property(connector => connector.IsActive).HasColumnName("is_active").HasDefaultValue(true);
            entity.Property(connector => connector.ConcurrencyStamp).HasColumnName("concurrency_stamp").HasMaxLength(64).IsRequired();
            entity.Property(connector => connector.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
        });

        modelBuilder.Entity<IntegrationLogEntry>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "integration_logs");
            entity.HasIndex(log => log.IntegrationKey);
            entity.HasIndex(log => log.Direction);
            entity.HasIndex(log => log.IntegrationType);
            entity.HasIndex(log => log.Status);
            entity.HasIndex(log => new { log.SourceType, log.SourceId });
            entity.HasIndex(log => new { log.TargetEntityType, log.TargetEntityId });
            entity.HasIndex(log => log.RetryNextAttemptAt);
            entity.HasIndex(log => log.CreatedAt);
            entity.Property(log => log.Direction).HasColumnName("direction").HasMaxLength(40).IsRequired();
            entity.Property(log => log.IntegrationType).HasColumnName("integration_type").HasMaxLength(80).IsRequired();
            entity.Property(log => log.IntegrationKey).HasColumnName("integration_key").HasMaxLength(120).IsRequired();
            entity.Property(log => log.SourceType).HasColumnName("source_type").HasMaxLength(80).IsRequired();
            entity.Property(log => log.SourceId).HasColumnName("source_id").HasColumnType("uuid");
            entity.Property(log => log.TargetEntityType).HasColumnName("target_entity_type").HasMaxLength(80);
            entity.Property(log => log.TargetEntityId).HasColumnName("target_entity_id").HasColumnType("uuid");
            entity.Property(log => log.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(log => log.AttemptCount).HasColumnName("attempt_count").HasDefaultValue(0);
            entity.Property(log => log.MaxAttempts).HasColumnName("max_attempts").HasDefaultValue(3);
            entity.Property(log => log.IsRetryable).HasColumnName("is_retryable").HasDefaultValue(false);
            entity.Property(log => log.RetryNextAttemptAt).HasColumnName("retry_next_attempt_at");
            entity.Property(log => log.RetryLockedAt).HasColumnName("retry_locked_at");
            entity.Property(log => log.RetryCompletedAt).HasColumnName("retry_completed_at");
            entity.Property(log => log.RetryExhaustedAt).HasColumnName("retry_exhausted_at");
            entity.Property(log => log.RetryRequestedAt).HasColumnName("retry_requested_at");
            entity.Property(log => log.RetryRequestedById).HasColumnName("retry_requested_by_id").HasColumnType("uuid");
            entity.Property(log => log.RequestMetadataJson).HasColumnName("request_metadata_json").HasColumnType("jsonb");
            entity.Property(log => log.ResponseMetadataJson).HasColumnName("response_metadata_json").HasColumnType("jsonb");
            entity.Property(log => log.ErrorCode).HasColumnName("error_code").HasMaxLength(120);
            entity.Property(log => log.ErrorMessage).HasColumnName("error_message").HasMaxLength(2000);
            entity.Property(log => log.StartedAt).HasColumnName("started_at").IsRequired();
            entity.Property(log => log.CompletedAt).HasColumnName("completed_at");
            entity
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(log => log.CreatedById)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(log => log.RetryRequestedBy)
                .WithMany()
                .HasForeignKey(log => log.RetryRequestedById)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<IncomingWebhookListener>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "incoming_webhook_listeners");
            entity.HasIndex(listener => listener.ListenerKey).IsUnique();
            entity.HasIndex(listener => listener.SecretPrefix).IsUnique();
            entity.HasIndex(listener => listener.TargetFormId);
            entity.HasIndex(listener => listener.IsActive);
            entity.HasIndex(listener => listener.CreatedById);
            entity.Property(listener => listener.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(listener => listener.ListenerKey).HasColumnName("listener_key").HasMaxLength(120).IsRequired();
            entity.Property(listener => listener.TargetFormId).HasColumnName("target_form_id").HasColumnType("uuid").IsRequired();
            entity.Property(listener => listener.Action).HasColumnName("action").HasMaxLength(40).IsRequired();
            entity.Property(listener => listener.AuthMode).HasColumnName("auth_mode").HasMaxLength(40).IsRequired();
            entity.Property(listener => listener.SecretPrefix).HasColumnName("secret_prefix").HasMaxLength(80);
            entity.Property(listener => listener.SecretHash).HasColumnName("secret_hash").HasMaxLength(128);
            entity.Property(listener => listener.SafeLookupFieldId).HasColumnName("safe_lookup_field_id").HasMaxLength(120);
            entity.Property(listener => listener.MappingJson).HasColumnName("mapping_json").HasColumnType("jsonb").IsRequired();
            entity.Property(listener => listener.IsActive).HasColumnName("is_active").HasDefaultValue(false);
            entity
                .HasOne(listener => listener.TargetForm)
                .WithMany()
                .HasForeignKey(listener => listener.TargetFormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(listener => listener.CreatedById)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<RecordImportJob>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "record_import_jobs");
            entity.HasIndex(job => job.FormId);
            entity.HasIndex(job => job.Status);
            entity.HasIndex(job => job.CreatedAt);
            entity.Property(job => job.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(job => job.IntegrationKey).HasColumnName("integration_key").HasMaxLength(120).IsRequired();
            entity.Property(job => job.FileName).HasColumnName("file_name").HasMaxLength(260);
            entity.Property(job => job.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(job => job.TotalRows).HasColumnName("total_rows").HasDefaultValue(0);
            entity.Property(job => job.SucceededRows).HasColumnName("succeeded_rows").HasDefaultValue(0);
            entity.Property(job => job.FailedRows).HasColumnName("failed_rows").HasDefaultValue(0);
            entity.Property(job => job.StartedAt).HasColumnName("started_at").IsRequired();
            entity.Property(job => job.CompletedAt).HasColumnName("completed_at");
            entity.Property(job => job.MappingJson).HasColumnName("mapping_json").HasColumnType("jsonb").IsRequired();
            entity
                .HasOne(job => job.Form)
                .WithMany()
                .HasForeignKey(job => job.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(job => job.CreatedById)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<RecordImportJobRow>(entity =>
        {
            entity.ToTable("record_import_job_rows");
            entity.HasKey(row => row.Id);
            entity.HasIndex(row => row.ImportJobId);
            entity.HasIndex(row => row.Status);
            entity.HasIndex(row => new { row.ImportJobId, row.RowNumber }).IsUnique();
            entity.Property(row => row.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(row => row.ImportJobId).HasColumnName("import_job_id").HasColumnType("uuid").IsRequired();
            entity.Property(row => row.RowNumber).HasColumnName("row_number").IsRequired();
            entity.Property(row => row.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(row => row.RecordId).HasColumnName("record_id").HasColumnType("uuid");
            entity.Property(row => row.ErrorsJson).HasColumnName("errors_json").HasColumnType("jsonb");
            entity
                .HasOne(row => row.ImportJob)
                .WithMany(job => job.Rows)
                .HasForeignKey(row => row.ImportJobId)
                .OnDelete(DeleteBehavior.Cascade);
            entity
                .HasOne(row => row.Record)
                .WithMany()
                .HasForeignKey(row => row.RecordId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ExternalExportJob>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "external_export_jobs");
            entity.HasIndex(job => job.SourceType);
            entity.HasIndex(job => job.Status);
            entity.HasIndex(job => job.FormId);
            entity.HasIndex(job => job.ReportId);
            entity.HasIndex(job => job.CreatedAt);
            entity.Property(job => job.SourceType).HasColumnName("source_type").HasMaxLength(40).IsRequired();
            entity.Property(job => job.Format).HasColumnName("format").HasMaxLength(40).IsRequired();
            entity.Property(job => job.IntegrationKey).HasColumnName("integration_key").HasMaxLength(120).IsRequired();
            entity.Property(job => job.FormId).HasColumnName("form_id").HasColumnType("uuid");
            entity.Property(job => job.ReportId).HasColumnName("report_id").HasColumnType("uuid");
            entity.Property(job => job.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(job => job.RowCount).HasColumnName("row_count").HasDefaultValue(0);
            entity.Property(job => job.ArtifactFileName).HasColumnName("artifact_file_name").HasMaxLength(260);
            entity.Property(job => job.ArtifactContentType).HasColumnName("artifact_content_type").HasMaxLength(120);
            entity.Property(job => job.ArtifactSizeBytes).HasColumnName("artifact_size_bytes").HasDefaultValue(0L);
            entity.Property(job => job.ArtifactContent).HasColumnName("artifact_content");
            entity.Property(job => job.StartedAt).HasColumnName("started_at").IsRequired();
            entity.Property(job => job.CompletedAt).HasColumnName("completed_at");
            entity.Property(job => job.RequestJson).HasColumnName("request_json").HasColumnType("jsonb").IsRequired();
            entity.Property(job => job.ArtifactMetadataJson).HasColumnName("artifact_metadata_json").HasColumnType("jsonb");
            entity
                .HasOne(job => job.Form)
                .WithMany()
                .HasForeignKey(job => job.FormId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(job => job.Report)
                .WithMany()
                .HasForeignKey(job => job.ReportId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne<User>()
                .WithMany()
                .HasForeignKey(job => job.CreatedById)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }

    private static void ConfigureProcessingJobs(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ProcessingJobDefinition>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "processing_job_definitions");
            entity.HasIndex(job => new { job.IsEnabled, job.NextRunAt });
            entity.HasIndex(job => job.Kind);
            entity.HasIndex(job => job.OwnerUserId);
            entity.HasIndex(job => job.FormId);
            entity.HasIndex(job => job.ReportId);
            entity.Property(job => job.Name).HasColumnName("name").HasMaxLength(160).IsRequired();
            entity.Property(job => job.Kind).HasColumnName("kind").HasMaxLength(40).IsRequired();
            entity.Property(job => job.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(job => job.ScheduleJson).HasColumnName("schedule_json").HasColumnType("jsonb");
            entity.Property(job => job.RetryPolicyJson).HasColumnName("retry_policy_json").HasColumnType("jsonb").IsRequired();
            entity.Property(job => job.FailureNotificationPolicyJson).HasColumnName("failure_notification_policy_json").HasColumnType("jsonb")
                .HasDefaultValueSql("'{\"isEnabled\":false,\"includeOwner\":false,\"recipientUserIds\":[]}'::jsonb").IsRequired();
            entity.Property(job => job.IsEnabled).HasColumnName("is_enabled").HasDefaultValue(false);
            entity.Property(job => job.NextRunAt).HasColumnName("next_run_at");
            entity.Property(job => job.ScheduleLockedAt).HasColumnName("schedule_locked_at");
            entity.Property(job => job.ScheduleClaimId).HasColumnName("schedule_claim_id").HasColumnType("uuid");
            entity.Property(job => job.OwnerUserId).HasColumnName("owner_user_id").HasColumnType("uuid").IsRequired();
            entity.Property(job => job.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(job => job.ReportId).HasColumnName("report_id").HasColumnType("uuid");
            entity.Property(job => job.ConcurrencyStamp).HasColumnName("concurrency_stamp").HasMaxLength(64).IsRequired();
            entity.Property(job => job.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
            entity.HasOne(job => job.OwnerUser).WithMany().HasForeignKey(job => job.OwnerUserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(job => job.Form).WithMany().HasForeignKey(job => job.FormId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(job => job.Report).WithMany().HasForeignKey(job => job.ReportId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ProcessingJobRun>(entity =>
        {
            ConfigureAuditedAggregateRoot(entity, "processing_job_runs");
            entity.HasIndex(run => run.DefinitionId)
                .IsUnique()
                .HasFilter("\"status\" IN ('pending', 'running')");
            entity.HasIndex(run => new { run.Status, run.NextAttemptAt });
            entity.HasIndex(run => run.CreatedAt);
            entity.HasIndex(run => run.RetrySourceRunId);
            entity.Property(run => run.DefinitionId).HasColumnName("definition_id").HasColumnType("uuid").IsRequired();
            entity.Property(run => run.Source).HasColumnName("source").HasMaxLength(40).IsRequired();
            entity.Property(run => run.Status).HasColumnName("status").HasMaxLength(40).IsRequired();
            entity.Property(run => run.Attempt).HasColumnName("attempt").IsRequired();
            entity.Property(run => run.MaxAttempts).HasColumnName("max_attempts").IsRequired();
            entity.Property(run => run.NextAttemptAt).HasColumnName("next_attempt_at").IsRequired();
            entity.Property(run => run.ClaimId).HasColumnName("claim_id").HasColumnType("uuid");
            entity.Property(run => run.LockedAt).HasColumnName("locked_at");
            entity.Property(run => run.StartedAt).HasColumnName("started_at");
            entity.Property(run => run.CompletedAt).HasColumnName("completed_at");
            entity.Property(run => run.ErrorCode).HasColumnName("error_code").HasMaxLength(120);
            entity.Property(run => run.ErrorMessage).HasColumnName("error_message").HasMaxLength(1000);
            entity.Property(run => run.InputFileName).HasColumnName("input_file_name").HasMaxLength(260);
            entity.Property(run => run.InputSizeBytes).HasColumnName("input_size_bytes").HasDefaultValue(0L);
            entity.Property(run => run.InputChecksum).HasColumnName("input_checksum").HasMaxLength(64);
            entity.Property(run => run.InputContent).HasColumnName("input_content");
            entity.Property(run => run.RecordImportJobId).HasColumnName("record_import_job_id").HasColumnType("uuid");
            entity.Property(run => run.ExternalExportJobId).HasColumnName("external_export_job_id").HasColumnType("uuid");
            entity.Property(run => run.RetrySourceRunId).HasColumnName("retry_source_run_id").HasColumnType("uuid");
            entity.Property(run => run.ResultJson).HasColumnName("result_json").HasColumnType("jsonb");
            entity.Property(run => run.ConcurrencyStamp).HasColumnName("concurrency_stamp").HasMaxLength(64).IsRequired();
            entity.Property(run => run.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
            entity.HasOne(run => run.Definition).WithMany(job => job.Runs).HasForeignKey(run => run.DefinitionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(run => run.RecordImportJob).WithMany().HasForeignKey(run => run.RecordImportJobId).OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(run => run.ExternalExportJob).WithMany().HasForeignKey(run => run.ExternalExportJobId).OnDelete(DeleteBehavior.SetNull);
            entity.HasOne(run => run.RetrySourceRun).WithMany().HasForeignKey(run => run.RetrySourceRunId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ProcessingOperationalLog>(entity =>
        {
            entity.ToTable("processing_operational_logs");
            entity.HasKey(log => log.Id);
            entity.HasIndex(log => new { log.WorkspaceId, log.EventKey }).IsUnique();
            entity.HasIndex(log => new { log.WorkspaceId, log.OccurredAt });
            entity.HasIndex(log => new { log.WorkspaceId, log.Severity, log.OccurredAt });
            entity.HasIndex(log => new { log.DefinitionId, log.OccurredAt });
            entity.HasIndex(log => new { log.RunId, log.EventCode });
            entity.Property(log => log.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(log => log.WorkspaceId).HasColumnName("workspace_id").HasColumnType("uuid").IsRequired();
            entity.Property(log => log.DefinitionId).HasColumnName("definition_id").HasColumnType("uuid").IsRequired();
            entity.Property(log => log.RunId).HasColumnName("run_id").HasColumnType("uuid");
            entity.Property(log => log.Kind).HasColumnName("kind").HasMaxLength(40).IsRequired();
            entity.Property(log => log.Severity).HasColumnName("severity").HasMaxLength(20).IsRequired();
            entity.Property(log => log.EventCode).HasColumnName("event_code").HasMaxLength(80).IsRequired();
            entity.Property(log => log.EventKey).HasColumnName("event_key").HasMaxLength(160).IsRequired();
            entity.Property(log => log.Message).HasColumnName("message").HasMaxLength(500).IsRequired();
            entity.Property(log => log.Attempt).HasColumnName("attempt");
            entity.Property(log => log.MaxAttempts).HasColumnName("max_attempts");
            entity.Property(log => log.ErrorCode).HasColumnName("error_code").HasMaxLength(120);
            entity.Property(log => log.DurationMilliseconds).HasColumnName("duration_milliseconds");
            entity.Property(log => log.RecordImportJobId).HasColumnName("record_import_job_id").HasColumnType("uuid");
            entity.Property(log => log.ExternalExportJobId).HasColumnName("external_export_job_id").HasColumnType("uuid");
            entity.Property(log => log.OccurredAt).HasColumnName("occurred_at").IsRequired();
            entity.Property(log => log.CreatedAt).HasColumnName("created_at").IsRequired();
            entity.HasOne(log => log.Definition).WithMany(job => job.OperationalLogs).HasForeignKey(log => log.DefinitionId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(log => log.Run).WithMany().HasForeignKey(log => log.RunId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne<RecordImportJob>().WithMany().HasForeignKey(log => log.RecordImportJobId).OnDelete(DeleteBehavior.SetNull);
            entity.HasOne<ExternalExportJob>().WithMany().HasForeignKey(log => log.ExternalExportJobId).OnDelete(DeleteBehavior.SetNull);
        });
    }

    private static void ConfigurePrinting(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<PrintTemplate>(entity =>
        {
            ConfigureFullAuditedAggregateRoot(entity, "print_templates");
            entity.HasIndex(template => template.FormId);
            entity.HasIndex(template => template.ReportId);
            entity.HasIndex(template => template.Type);
            entity.HasIndex(template => template.CurrentVersionId);
            entity.HasIndex(template => template.CreatedById);
            entity.Property(template => template.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(template => template.ReportId).HasColumnName("report_id").HasColumnType("uuid");
            entity.Property(template => template.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(template => template.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(template => template.Type).HasColumnName("type").HasMaxLength(40).IsRequired();
            entity.Property(template => template.CurrentVersionId).HasColumnName("current_version_id").HasColumnType("uuid");
            entity.Property(template => template.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity
                .HasOne(template => template.Form)
                .WithMany()
                .HasForeignKey(template => template.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(template => template.Report)
                .WithMany()
                .HasForeignKey(template => template.ReportId)
                .OnDelete(DeleteBehavior.SetNull);
            entity
                .HasOne(template => template.CurrentVersion)
                .WithMany()
                .HasForeignKey(template => template.CurrentVersionId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<PrintTemplateVersion>(entity =>
        {
            ConfigureCreationAuditedEntity(entity, "print_template_versions");
            entity.HasIndex(version => version.PrintTemplateId);
            entity.HasIndex(version => new { version.PrintTemplateId, version.VersionNumber }).IsUnique();
            entity.HasIndex(version => version.FormId);
            entity.HasIndex(version => version.ReportId);
            entity.HasIndex(version => version.PublishedAt);
            entity.Property(version => version.PrintTemplateId).HasColumnName("print_template_id").HasColumnType("uuid").IsRequired();
            entity.Property(version => version.FormId).HasColumnName("form_id").HasColumnType("uuid").IsRequired();
            entity.Property(version => version.ReportId).HasColumnName("report_id").HasColumnType("uuid");
            entity.Property(version => version.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            entity.Property(version => version.Description).HasColumnName("description").HasMaxLength(1000);
            entity.Property(version => version.Type).HasColumnName("type").HasMaxLength(40).IsRequired();
            entity.Property(version => version.VersionNumber).HasColumnName("version_number").IsRequired();
            entity.Property(version => version.ConfigJson).HasColumnName("config_json").HasColumnType("jsonb").IsRequired();
            entity.Property(version => version.PublishedById).HasColumnName("published_by_id").HasColumnType("uuid");
            entity.Property(version => version.PublishedAt).HasColumnName("published_at");
            entity.Property(version => version.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
            entity
                .HasOne(version => version.PrintTemplate)
                .WithMany(template => template.Versions)
                .HasForeignKey(version => version.PrintTemplateId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(version => version.Form)
                .WithMany()
                .HasForeignKey(version => version.FormId)
                .OnDelete(DeleteBehavior.Restrict);
            entity
                .HasOne(version => version.Report)
                .WithMany()
                .HasForeignKey(version => version.ReportId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }

    private static void ConfigureAuditLogs(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AuditLogEntry>(entity =>
        {
            entity.ToTable("audit_logs");
            entity.HasKey(auditLog => auditLog.Id);
            entity.HasIndex(auditLog => new { auditLog.EntityType, auditLog.EntityId });
            entity.HasIndex(auditLog => auditLog.UserId);
            entity.HasIndex(auditLog => auditLog.CreatedAt);
            entity.Property(auditLog => auditLog.Id).HasColumnName("id").HasColumnType("uuid");
            entity.Property(auditLog => auditLog.EntityType).HasColumnName("entity_type").HasMaxLength(80).IsRequired();
            entity.Property(auditLog => auditLog.EntityId).HasColumnName("entity_id").HasColumnType("uuid").IsRequired();
            entity.Property(auditLog => auditLog.Action).HasColumnName("action").HasMaxLength(80).IsRequired();
            entity.Property(auditLog => auditLog.UserId).HasColumnName("user_id").HasColumnType("uuid");
            entity.Property(auditLog => auditLog.BeforeJson).HasColumnName("before_json").HasColumnType("jsonb");
            entity.Property(auditLog => auditLog.AfterJson).HasColumnName("after_json").HasColumnType("jsonb");
            entity.Property(auditLog => auditLog.MetadataJson).HasColumnName("metadata_json").HasColumnType("jsonb");
            entity.Property(auditLog => auditLog.CreatedAt).HasColumnName("created_at");
            entity
                .HasOne(auditLog => auditLog.User)
                .WithMany()
                .HasForeignKey(auditLog => auditLog.UserId)
                .OnDelete(DeleteBehavior.SetNull);
        });
    }

    private static void ConfigureCreationAuditedEntity<TEntity>(EntityTypeBuilder<TEntity> entity, string tableName)
        where TEntity : CreationAuditedEntity<Guid>
    {
        entity.ToTable(tableName);
        entity.HasKey(item => item.Id);
        entity.Property(item => item.Id).HasColumnName("id").HasColumnType("uuid");
        entity.Property(item => item.CreatedAt).HasColumnName("created_at");
        entity.Property(item => item.CreatedById).HasColumnName("created_by_id").HasColumnType("uuid");
    }

    private static void ConfigureAuditedAggregateRoot<TEntity>(EntityTypeBuilder<TEntity> entity, string tableName)
        where TEntity : AuditedAggregateRoot<Guid>, IHasConcurrencyStamp, IHasExtraProperties
    {
        entity.ToTable(tableName);
        entity.HasKey(item => item.Id);
        entity.Property(item => item.Id).HasColumnName("id").HasColumnType("uuid");
        entity.Property(item => item.CreatedAt).HasColumnName("created_at");
        entity.Property(item => item.CreatedById).HasColumnName("created_by_id").HasColumnType("uuid");
        entity.Property(item => item.UpdatedAt).HasColumnName("updated_at");
        entity.Property(item => item.UpdatedById).HasColumnName("updated_by_id").HasColumnType("uuid");
        entity.Property(item => item.ConcurrencyStamp)
            .HasColumnName("concurrency_stamp")
            .HasMaxLength(40)
            .IsRequired()
            .IsConcurrencyToken();
        entity.Property(item => item.ExtraPropertiesJson).HasColumnName("extra_properties_json").HasColumnType("jsonb");
    }

    private static void ConfigureAuditedEntity<TEntity>(EntityTypeBuilder<TEntity> entity, string tableName)
        where TEntity : AuditedEntity<Guid>
    {
        ConfigureCreationAuditedEntity(entity, tableName);
        entity.Property(item => item.UpdatedAt).HasColumnName("updated_at");
        entity.Property(item => item.UpdatedById).HasColumnName("updated_by_id").HasColumnType("uuid");
    }

    private static void ConfigureFullAuditedAggregateRoot<TEntity>(EntityTypeBuilder<TEntity> entity, string tableName)
        where TEntity : FullAuditedAggregateRoot<Guid>, IHasConcurrencyStamp, IHasExtraProperties
    {
        ConfigureAuditedAggregateRoot(entity, tableName);
        entity.Property(item => item.IsDeleted).HasColumnName("is_deleted").HasDefaultValue(false);
        entity.Property(item => item.DeletedAt).HasColumnName("deleted_at");
        entity.Property(item => item.DeletedById).HasColumnName("deleted_by_id").HasColumnType("uuid");
    }
}
