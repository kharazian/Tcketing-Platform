using TicketingPlatform.Api.Application.Common;
using TicketingPlatform.Api.Platform;
namespace TicketingPlatform.Api.Modules.Ticketing;

public sealed class TicketingModule : IPlatformApiModule
{
    public string Id => "app.ticketing";
    public string Name => "Read-only ticketing";
    public ModuleOwner Owner => ModuleOwner.App;
    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        var group = endpoints.MapGroup("/api/ticketing").RequireAuthorization().WithTags("Ticketing");
        group.MapGet("/tickets", ([AsParameters] TicketQuery query, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => Results.Ok(await service.ListAsync(context.User, query, ct))));
        group.MapGet("/summary", ([AsParameters] TicketQuery query, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => Results.Ok(await service.SummaryAsync(context.User, query, ct))));
        group.MapGet("/source", (TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => Results.Ok(await service.SourceAsync(context.User, ct))));
        group.MapGet("/export.csv", ([AsParameters] TicketQuery query, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => Results.File(await service.ExportAsync(context.User, query, ct), "text/csv; charset=utf-8", "tickets.csv")));
        group.MapGet("/tickets/{id}", (string id, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => await service.FindAsync(context.User, id, ct) is { } row ? Results.Ok(row) : Results.NotFound()));
        group.MapGet("/tickets/{id}/notes", (string id, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => await service.NotesAsync(context.User, id, ct) is { } notes ? Results.Ok(notes) : Results.NotFound()));
        group.MapPost("/tickets/{id}/notes", (string id, CreateTicketNoteRequest request, TicketingService service, HttpContext context, CancellationToken ct) => Handle(async () => await service.AddNoteAsync(context.User, id, request.Body, ct) is { } note ? Results.Created($"/api/ticketing/tickets/{Uri.EscapeDataString(id)}/notes", note) : Results.NotFound()));
    }
    private static async Task<IResult> Handle(Func<Task<IResult>> action)
    {
        try { return await action(); }
        catch (ApplicationAccessDeniedException) { return Results.Forbid(); }
        catch (TicketingValidationException exception) { return Results.Problem(exception.Message, statusCode: 400, title: "Invalid ticketing request"); }
    }
}
