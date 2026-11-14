using System.Text.Json;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Infrastructure.Persistence;
using TicketingPlatform.Api.Modules.Forms;
using TicketingPlatform.Api.Modules.Identity;
using TicketingPlatform.Api.Modules.Triggers;

namespace TicketingPlatform.Api.Modules.Records;

public sealed class RecordMutationService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly TicketingPlatformDbContext dbContext;
    private readonly TriggerEventOutbox triggerEventOutbox;
    private readonly RecordLookupService recordLookup;
    private readonly FileAttachmentService attachments;
    private readonly RecordRelationshipService relationships;

    public RecordMutationService(
        TicketingPlatformDbContext dbContext,
        TriggerEventOutbox triggerEventOutbox,
        RecordLookupService recordLookup,
        FileAttachmentService attachments,
        RecordRelationshipService relationships)
    {
        this.dbContext = dbContext;
        this.triggerEventOutbox = triggerEventOutbox;
        this.recordLookup = recordLookup;
        this.attachments = attachments;
        this.relationships = relationships;
    }

    public async Task<FormRecordDetailDto> UpdateRecordAsync(
        Guid recordId,
        UpdateRecordRequest request,
        ClaimsPrincipal principal,
        Guid? updatedById,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        if (request.Values is null)
        {
            throw new RecordMutationException(
                StatusCodes.Status400BadRequest,
                "Record values are required.",
                new[] { new FormValidationError("values", "record.values_required", "Record values are required.") });
        }

        if (string.IsNullOrWhiteSpace(request.ConcurrencyStamp))
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Record concurrency stamp is required.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var record = await dbContext.Records
            .Include(candidate => candidate.FormVersion)
            .FirstOrDefaultAsync(candidate => candidate.Id == recordId && !candidate.IsDeleted, cancellationToken);

        if (record is null)
        {
            throw new RecordMutationException(StatusCodes.Status404NotFound, "Record was not found.");
        }

        if (!await permissionService.CanAccessRecordAsync(principal, record, PlatformPermissions.Form.Edit, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status403Forbidden, "Record access was denied.");
        }

        EnsureConcurrencyStamp(record.ConcurrencyStamp, request.ConcurrencyStamp);

        if (record.FormVersion is null)
        {
            throw new RecordMutationException(StatusCodes.Status409Conflict, "Record form version was not found.");
        }

        var schema = DeserializeSchema(record.FormVersion.SchemaJson);
        if (schema is null)
        {
            throw new RecordMutationException(StatusCodes.Status409Conflict, "Record form version schema is invalid.");
        }

        var fieldAccess = await permissionService.GetFieldAccessAsync(principal, record.FormId, cancellationToken);
        var currentValues = DeserializeValues(record.ValuesJson);
        var effectiveValues = MergeProtectedValues(currentValues, request.Values, fieldAccess, schema);
        var beforeSnapshot = ToTriggerSnapshot(record, currentValues);
        var changedFieldIds = GetChangedFieldIds(currentValues, effectiveValues);

        var validation = FormSchemaValidator.ValidateRecordValues(schema, effectiveValues);
        if (!validation.Valid)
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Record values are invalid.", validation.Errors);
        }

        var lookupValidation = await recordLookup.ValidateLookupValuesAsync(
            principal,
            schema,
            effectiveValues,
            currentValues,
            permissionService,
            cancellationToken);
        if (lookupValidation.Count > 0)
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Record values are invalid.", lookupValidation);
        }

        var attachmentValidation = await attachments.ValidateAndClaimAsync(record.Id, record.FormId, record.FormVersionId, schema, currentValues, effectiveValues, updatedById, cancellationToken);
        if (attachmentValidation.Count > 0)
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Record values are invalid.", attachmentValidation);
        await relationships.SynchronizeAsync(record.Id, record.FormId, record.FormVersionId, schema, effectiveValues, updatedById, cancellationToken);

        record.ValuesJson = JsonSerializer.SerializeToDocument(effectiveValues, JsonOptions);
        record.UpdatedById = updatedById;
        AddAudit(record.Id, "record_updated", updatedById);
        var afterSnapshot = ToTriggerSnapshot(record, effectiveValues);
        EnqueueRecordEvent(
            TriggerEvents.RecordUpdated,
            updatedById,
            beforeSnapshot,
            afterSnapshot,
            changedFieldIds,
            beforeSnapshot.Status,
            afterSnapshot.Status,
            beforeSnapshot.AssignedToUserId,
            afterSnapshot.AssignedToUserId,
            beforeSnapshot.AssignedGroupId,
            afterSnapshot.AssignedGroupId);

        if (changedFieldIds.Count > 0)
        {
            EnqueueRecordEvent(
                TriggerEvents.FieldChanged,
                updatedById,
                beforeSnapshot,
                afterSnapshot,
                changedFieldIds,
                beforeSnapshot.Status,
                afterSnapshot.Status,
                beforeSnapshot.AssignedToUserId,
                afterSnapshot.AssignedToUserId,
                beforeSnapshot.AssignedGroupId,
                afterSnapshot.AssignedGroupId);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var visibleValues = MaskValues(effectiveValues, fieldAccess.HiddenFieldIds);
        var visibleSchema = RemoveHiddenFieldsFromSchema(schema, fieldAccess.HiddenFieldIds);
        var displayValues = await recordLookup.ResolveLookupDisplayValuesAsync(
            principal,
            visibleSchema,
            new[] { visibleValues },
            permissionService,
            cancellationToken);

        return ToDetailDto(
            record,
            visibleValues,
            visibleSchema,
            fieldAccess.ReadOnlyFieldIds,
            displayValues[0]);
    }

    public async Task<bool> DeleteRecordAsync(
        Guid recordId,
        ClaimsPrincipal principal,
        Guid? deletedById,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var record = await dbContext.Records
            .FirstOrDefaultAsync(candidate => candidate.Id == recordId && !candidate.IsDeleted, cancellationToken);

        if (record is null)
        {
            return false;
        }

        if (!await permissionService.CanAccessRecordAsync(principal, record, PlatformPermissions.Form.Delete, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status403Forbidden, "Record access was denied.");
        }

        await relationships.EnsureTargetCanBeDeletedAsync(record, cancellationToken);
        await relationships.RemoveOutgoingAsync(record.Id, cancellationToken);

        record.Status = RecordStatuses.Deleted;
        record.DeletedById = deletedById;
        AddAudit(record.Id, "record_deleted", deletedById);
        dbContext.Records.Remove(record);

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return true;
    }

    public async Task<FormRecordDetailDto> AssignRecordAsync(
        Guid recordId,
        AssignRecordRequest request,
        ClaimsPrincipal principal,
        Guid? updatedById,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var record = await dbContext.Records
            .Include(candidate => candidate.FormVersion)
            .FirstOrDefaultAsync(candidate => candidate.Id == recordId && !candidate.IsDeleted, cancellationToken);

        if (record is null)
        {
            throw new RecordMutationException(StatusCodes.Status404NotFound, "Record was not found.");
        }

        if (!await permissionService.CanAccessRecordAsync(principal, record, PlatformPermissions.Form.Assign, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status403Forbidden, "Record access was denied.");
        }

        EnsureConcurrencyStamp(record.ConcurrencyStamp, request.ConcurrencyStamp);
        await EnsureAssignmentTargetsAsync(request.AssignedToUserId, request.AssignedGroupId, cancellationToken);

        var currentValues = DeserializeValues(record.ValuesJson);
        var beforeSnapshot = ToTriggerSnapshot(record, currentValues);
        var previousAssignedToUserId = record.AssignedToUserId;
        var previousAssignedGroupId = record.AssignedGroupId;
        record.AssignedToUserId = NormalizeNullableId(request.AssignedToUserId);
        record.AssignedGroupId = NormalizeNullableId(request.AssignedGroupId);
        record.UpdatedById = updatedById;
        AddAudit(record.Id, "record_assigned", updatedById);

        if (previousAssignedToUserId != record.AssignedToUserId || previousAssignedGroupId != record.AssignedGroupId)
        {
            EnqueueRecordEvent(
                TriggerEvents.RecordAssigned,
                updatedById,
                beforeSnapshot,
                ToTriggerSnapshot(record, currentValues),
                Array.Empty<string>(),
                beforeSnapshot.Status,
                record.Status,
                previousAssignedToUserId,
                record.AssignedToUserId,
                previousAssignedGroupId,
                record.AssignedGroupId);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await ToDetailDtoAsync(record, principal, permissionService, cancellationToken);
    }

    public async Task<FormRecordDetailDto> ChangeStatusAsync(
        Guid recordId,
        ChangeRecordStatusRequest request,
        ClaimsPrincipal principal,
        Guid? updatedById,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Status))
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Record status is required.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var record = await dbContext.Records
            .Include(candidate => candidate.FormVersion)
            .FirstOrDefaultAsync(candidate => candidate.Id == recordId && !candidate.IsDeleted, cancellationToken);

        if (record is null)
        {
            throw new RecordMutationException(StatusCodes.Status404NotFound, "Record was not found.");
        }

        if (!await permissionService.CanAccessRecordAsync(principal, record, PlatformPermissions.Form.ChangeStatus, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status403Forbidden, "Record access was denied.");
        }

        EnsureConcurrencyStamp(record.ConcurrencyStamp, request.ConcurrencyStamp);
        var currentValues = DeserializeValues(record.ValuesJson);
        var beforeSnapshot = ToTriggerSnapshot(record, currentValues);
        var previousStatus = record.Status;
        record.Status = request.Status.Trim();
        record.UpdatedById = updatedById;
        AddAudit(record.Id, "record_status_changed", updatedById);

        if (!string.Equals(previousStatus, record.Status, StringComparison.Ordinal))
        {
            EnqueueRecordEvent(
                TriggerEvents.StatusChanged,
                updatedById,
                beforeSnapshot,
                ToTriggerSnapshot(record, currentValues),
                Array.Empty<string>(),
                previousStatus,
                record.Status,
                beforeSnapshot.AssignedToUserId,
                record.AssignedToUserId,
                beforeSnapshot.AssignedGroupId,
                record.AssignedGroupId);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await ToDetailDtoAsync(record, principal, permissionService, cancellationToken);
    }

    private static void EnsureConcurrencyStamp(string currentStamp, string requestedStamp)
    {
        if (!string.Equals(currentStamp, requestedStamp, StringComparison.Ordinal))
        {
            throw new RecordMutationException(StatusCodes.Status409Conflict, "The record was changed by another user.");
        }
    }

    private void AddAudit(Guid recordId, string action, Guid? userId)
    {
        dbContext.AuditLogs.Add(new AuditLogEntry
        {
            EntityType = "Record",
            EntityId = recordId,
            Action = action,
            UserId = userId
        });
    }

    private static FormRecordDetailDto ToDetailDto(
        FormRecord record,
        IReadOnlyDictionary<string, object?> values,
        FormSchemaDefinition schema,
        IReadOnlyCollection<string> readOnlyFieldIds,
        IReadOnlyDictionary<string, string>? displayValues = null)
    {
        return new FormRecordDetailDto(
            record.Id,
            record.FormId,
            record.FormVersionId,
            record.Status,
            record.OwnerId,
            record.DepartmentId,
            record.AssignedToUserId,
            record.AssignedGroupId,
            values,
            schema,
            readOnlyFieldIds,
            record.ConcurrencyStamp,
            record.CreatedAt,
            record.CreatedById,
            record.UpdatedAt,
            record.UpdatedById,
            displayValues);
    }

    private static FormSchemaDefinition? DeserializeSchema(JsonDocument? schemaJson)
    {
        return schemaJson?.RootElement.Deserialize<FormSchemaDefinition>(JsonOptions);
    }

    private async Task<FormRecordDetailDto> ToDetailDtoAsync(
        FormRecord record,
        ClaimsPrincipal principal,
        PermissionService permissionService,
        CancellationToken cancellationToken)
    {
        if (record.FormVersion is null)
        {
            throw new RecordMutationException(StatusCodes.Status409Conflict, "Record form version was not found.");
        }

        var schema = DeserializeSchema(record.FormVersion.SchemaJson);
        if (schema is null)
        {
            throw new RecordMutationException(StatusCodes.Status409Conflict, "Record form version schema is invalid.");
        }

        var fieldAccess = await permissionService.GetFieldAccessAsync(principal, record.FormId, cancellationToken);
        var visibleSchema = RemoveHiddenFieldsFromSchema(schema, fieldAccess.HiddenFieldIds);
        var values = MaskValues(DeserializeValues(record.ValuesJson), fieldAccess.HiddenFieldIds);
        var displayValues = await recordLookup.ResolveLookupDisplayValuesAsync(
            principal,
            visibleSchema,
            new[] { values },
            permissionService,
            cancellationToken);

        return ToDetailDto(
            record,
            values,
            visibleSchema,
            fieldAccess.ReadOnlyFieldIds,
            displayValues[0]);
    }

    private async Task EnsureAssignmentTargetsAsync(Guid? assignedToUserId, Guid? assignedGroupId, CancellationToken cancellationToken)
    {
        var normalizedUserId = NormalizeNullableId(assignedToUserId);
        var normalizedGroupId = NormalizeNullableId(assignedGroupId);

        if (normalizedUserId is not null
            && !await dbContext.Users.AnyAsync(user => user.Id == normalizedUserId.Value && user.IsActive, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Assigned user was not found.");
        }

        if (normalizedGroupId is not null
            && !await dbContext.Groups.AnyAsync(group => group.Id == normalizedGroupId.Value && group.IsActive, cancellationToken))
        {
            throw new RecordMutationException(StatusCodes.Status400BadRequest, "Assigned group was not found.");
        }
    }

    private static IReadOnlyDictionary<string, object?> MergeProtectedValues(
        IReadOnlyDictionary<string, object?> currentValues,
        IReadOnlyDictionary<string, object?> requestedValues,
        FieldAccessResult fieldAccess,
        FormSchemaDefinition schema)
    {
        var merged = requestedValues.ToDictionary(pair => pair.Key, pair => pair.Value, StringComparer.Ordinal);
        var blocked = fieldAccess.HiddenFieldIds
            .Concat(fieldAccess.ReadOnlyFieldIds)
            .Concat(schema.Fields.Where(field => field.Type == FormFieldTypes.Autonumber).Select(field => field.Id))
            .Distinct(StringComparer.Ordinal)
            .ToArray();

        foreach (var fieldId in blocked)
        {
            var current = currentValues.TryGetValue(fieldId, out var currentValue)
                ? JsonSerializer.Serialize(currentValue, JsonOptions)
                : null;
            var requested = requestedValues.TryGetValue(fieldId, out var requestedValue)
                ? JsonSerializer.Serialize(requestedValue, JsonOptions)
                : null;

            if (requested is not null && !string.Equals(current, requested, StringComparison.Ordinal))
            {
                throw new RecordMutationException(StatusCodes.Status403Forbidden, $"Field '{fieldId}' cannot be changed.");
            }

            if (currentValues.TryGetValue(fieldId, out var protectedValue))
            {
                merged[fieldId] = protectedValue;
            }
            else
            {
                merged.Remove(fieldId);
            }
        }

        return merged;
    }

    private static IReadOnlyDictionary<string, object?> DeserializeValues(JsonDocument valuesJson)
    {
        return JsonSerializer.Deserialize<Dictionary<string, object?>>(valuesJson.RootElement.GetRawText(), JsonOptions)
            ?? new Dictionary<string, object?>();
    }

    private void EnqueueRecordEvent(
        string eventName,
        Guid? actorUserId,
        TriggerRecordSnapshot beforeSnapshot,
        TriggerRecordSnapshot afterSnapshot,
        IReadOnlyCollection<string> changedFieldIds,
        string? previousStatus,
        string? currentStatus,
        Guid? previousAssignedToUserId,
        Guid? currentAssignedToUserId,
        Guid? previousAssignedGroupId,
        Guid? currentAssignedGroupId)
    {
        triggerEventOutbox.Enqueue(new TriggerEventContext(
            eventName,
            afterSnapshot.FormId,
            afterSnapshot.RecordId,
            actorUserId,
            beforeSnapshot,
            afterSnapshot,
            changedFieldIds,
            previousStatus,
            currentStatus,
            previousAssignedToUserId,
            currentAssignedToUserId,
            previousAssignedGroupId,
            currentAssignedGroupId,
            DateTimeOffset.UtcNow));
    }

    private static TriggerRecordSnapshot ToTriggerSnapshot(FormRecord record, IReadOnlyDictionary<string, object?> values)
    {
        return new TriggerRecordSnapshot(
            record.Id,
            record.FormId,
            record.Status,
            record.OwnerId,
            record.DepartmentId,
            record.AssignedToUserId,
            record.AssignedGroupId,
            values);
    }

    private static IReadOnlyCollection<string> GetChangedFieldIds(
        IReadOnlyDictionary<string, object?> beforeValues,
        IReadOnlyDictionary<string, object?> afterValues)
    {
        return beforeValues.Keys
            .Concat(afterValues.Keys)
            .Distinct(StringComparer.Ordinal)
            .Where(fieldId => FieldChanged(fieldId, beforeValues, afterValues))
            .ToArray();
    }

    private static bool FieldChanged(
        string fieldId,
        IReadOnlyDictionary<string, object?> beforeValues,
        IReadOnlyDictionary<string, object?> afterValues)
    {
        var beforeHasValue = beforeValues.TryGetValue(fieldId, out var beforeValue);
        var afterHasValue = afterValues.TryGetValue(fieldId, out var afterValue);

        return beforeHasValue != afterHasValue
            || !string.Equals(ToComparableJson(beforeValue), ToComparableJson(afterValue), StringComparison.Ordinal);
    }

    private static string ToComparableJson(object? value)
    {
        return value switch
        {
            null => "null",
            JsonElement element => element.GetRawText(),
            JsonDocument document => document.RootElement.GetRawText(),
            _ => JsonSerializer.Serialize(value, JsonOptions)
        };
    }

    private static IReadOnlyDictionary<string, object?> MaskValues(
        IReadOnlyDictionary<string, object?> values,
        IReadOnlySet<string> hiddenFieldIds)
    {
        if (hiddenFieldIds.Count == 0)
        {
            return values;
        }

        return values
            .Where(pair => !hiddenFieldIds.Contains(pair.Key))
            .ToDictionary(pair => pair.Key, pair => pair.Value, StringComparer.Ordinal);
    }

    private static FormSchemaDefinition RemoveHiddenFieldsFromSchema(
        FormSchemaDefinition schema,
        IReadOnlySet<string> hiddenFieldIds)
    {
        if (hiddenFieldIds.Count == 0)
        {
            return schema;
        }

        return schema with
        {
            Fields = schema.Fields
                .Where(field => !hiddenFieldIds.Contains(field.Id))
                .ToArray(),
            Layout = RemoveHiddenFieldsFromLayout(schema.Layout, hiddenFieldIds)
        };
    }

    private static FormLayoutDefinition RemoveHiddenFieldsFromLayout(
        FormLayoutDefinition layout,
        IReadOnlySet<string> hiddenFieldIds)
    {
        return layout with
        {
            Pages = layout.Pages.Select(page => page with
            {
                Sections = page.Sections.Select(section => section with
                {
                    Rows = section.Rows.Select(row => row with
                    {
                        Columns = row.Columns.Select(column => column with
                        {
                            Fields = column.Fields
                                .Where(fieldId => !hiddenFieldIds.Contains(fieldId))
                                .ToArray()
                        }).ToArray()
                    }).ToArray()
                }).ToArray()
            }).ToArray()
        };
    }

    private static Guid? NormalizeNullableId(Guid? value)
    {
        return value is null || value == Guid.Empty ? null : value;
    }
}
