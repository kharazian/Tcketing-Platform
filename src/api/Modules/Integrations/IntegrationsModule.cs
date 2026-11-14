using TicketingPlatform.Api.Platform;

namespace TicketingPlatform.Api.Modules.Integrations;

public sealed class IntegrationsModule : IPlatformApiModule
{
    public string Id => "app.integrations";

    public string Name => "Integrations";

    public ModuleOwner Owner => ModuleOwner.App;

    public void MapEndpoints(IEndpointRouteBuilder endpoints)
    {
        endpoints.MapIntegrationsEndpoints();
    }
}
