using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TicketingPlatform.Api.Application.Common;
using TicketingPlatform.Api.Application.DataSources;
using TicketingPlatform.Api.Domain.Entities;
using TicketingPlatform.Api.Infrastructure.Persistence;
using TicketingPlatform.Api.Modules.Identity;
namespace TicketingPlatform.Api.Modules.Ticketing;

public sealed class TicketingService(ITicketSource source, PermissionService permissions,
    TicketingPlatformDbContext db, TimeProvider clock) : AuthorizedApplicationService(permissions)
{
    public async Task<TicketListResponse> ListAsync(ClaimsPrincipal principal, TicketQuery query, CancellationToken ct)
    { await RequireAsync(principal, TicketPermissions.View, ct); return new(await source.ListAsync(query, ct), source.Descriptor); }
    public async Task<TicketRecord?> FindAsync(ClaimsPrincipal principal, string id, CancellationToken ct)
    { await RequireAsync(principal, TicketPermissions.View, ct); ValidateId(id); return await source.FindAsync(id, ct); }
    public async Task<TicketSummary> SummaryAsync(ClaimsPrincipal principal, TicketQuery query, CancellationToken ct)
    { await RequireAsync(principal, TicketPermissions.View, ct); return await source.SummarizeAsync(query, ct); }
    public async Task<SourceDescriptor> SourceAsync(ClaimsPrincipal principal, CancellationToken ct)
    { await RequireAsync(principal, TicketPermissions.View, ct); return source.Descriptor; }
    public async Task<IReadOnlyList<TicketNoteDto>?> NotesAsync(ClaimsPrincipal principal, string id, CancellationToken ct)
    {
        if (await FindAsync(principal, id, ct) is null) return null;
        return await db.TicketNotes.AsNoTracking().Where(x => x.SourceKey == source.Descriptor.Key && x.ExternalTicketId == id)
            .OrderByDescending(x => x.CreatedAt).Take(100).Select(x => new TicketNoteDto(x.Id, x.Body, x.Author, x.CreatedAt)).ToArrayAsync(ct);
    }
    public async Task<TicketNoteDto?> AddNoteAsync(ClaimsPrincipal principal, string id, string? body, CancellationToken ct)
    {
        await RequireAsync(principal, TicketPermissions.Annotate, ct);
        if (await FindAsync(principal, id, ct) is null) return null;
        if (string.IsNullOrWhiteSpace(body) || body.Trim().Length > 4000) throw new TicketingValidationException("A note must contain 1–4000 characters.");
        Guid? actor = Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var parsed) ? parsed : null;
        var note = new TicketNote { Id = Guid.NewGuid(), SourceKey = source.Descriptor.Key, ExternalTicketId = id,
            Body = body.Trim(), Author = principal.Identity?.Name ?? "Administrator", CreatedAt = clock.GetUtcNow(), CreatedById = actor };
        db.TicketNotes.Add(note);
        db.AuditLogs.Add(new AuditLogEntry { Id = Guid.NewGuid(), EntityType = "TicketNote", EntityId = note.Id,
            Action = "ticket_note_created", UserId = actor, CreatedAt = clock.GetUtcNow(),
            MetadataJson = JsonSerializer.SerializeToDocument(new { note.SourceKey, note.ExternalTicketId }) });
        // One atomic SaveChanges transaction for the note and its audit event.
        await db.SaveChangesAsync(ct);
        return new(note.Id, note.Body, note.Author, note.CreatedAt);
    }
    public async Task<byte[]> ExportAsync(ClaimsPrincipal principal, TicketQuery query, CancellationToken ct)
    {
        await RequireAsync(principal, TicketPermissions.Export, ct);
        await RequireAsync(principal, TicketPermissions.View, ct);
        TicketQueryEngine.Validate(query);
        const int maxRows = 10000; var rows = new List<TicketRecord>();
        for (var pageNumber = 1; ; pageNumber++)
        {
            var page = await source.ListAsync(query with { Page = pageNumber, PageSize = 200 }, ct);
            if (page.Total > maxRows) throw new TicketingValidationException("Export is limited to 10000 rows. Apply filters first.");
            rows.AddRange(page.Items);
            if (rows.Count >= page.Total || page.Items.Count == 0) break;
            if (rows.Count >= maxRows) throw new TicketingValidationException("Export row limit reached.");
        }
        var builder = new StringBuilder("Number,Subject,Status,Priority,Requester,Assignee,Updated\r\n");
        foreach (var row in rows) builder.AppendLine(string.Join(",", new[] { row.Number, row.Subject, row.Status, row.Priority, row.Requester, row.Assignee ?? "", row.UpdatedAt.ToString("O") }.Select(CsvCell)));
        db.AuditLogs.Add(new AuditLogEntry { Id = Guid.NewGuid(), EntityType = "TicketExport", EntityId = Guid.NewGuid(),
            Action = "tickets_exported", CreatedAt = clock.GetUtcNow(),
            UserId = Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var actor) ? actor : null,
            MetadataJson = JsonSerializer.SerializeToDocument(new { Source = source.Descriptor.Key, Count = rows.Count }) });
        await db.SaveChangesAsync(ct);
        return Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(builder.ToString())).ToArray();
    }
    public static string CsvCell(string value)
    {
        var trimmed = value.TrimStart();
        if (trimmed.Length > 0 && "=+-@\t\r\n".Contains(trimmed[0]) || value.Length > 0 && "\t\r\n".Contains(value[0])) value = "'" + value;
        return "\"" + value.Replace("\"", "\"\"") + "\"";
    }
    private static void ValidateId(string id)
    { if (string.IsNullOrWhiteSpace(id) || id.Length > 200) throw new TicketingValidationException("Invalid external ticket identifier."); }
}
