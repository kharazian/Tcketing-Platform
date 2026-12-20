> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# V9 Start Here

This packet is the handoff for V9: Enterprise Platform.

## Current State

- V1 through V8 are complete for the current task lists.
- V8 finalized integrations and API foundations without adding tenant/workspace ownership, SSO, arbitrary custom code, public links, or broad external sync.
- The V8 finalization packet is `docs/V8_FINALIZATION.md`.
- V9 is complete for tasks 001 through 010, ending with payload-safe compliance posture and audit administration. See `docs/V9_FINALIZATION.md`.
- The working branch used for preparation was `dev`.

## Read In This Order

1. `AGENTS.md`
2. `docs/MASTER_PRD_FOR_AI.md`
3. `docs/ROADMAP.md`
4. `docs/CREATOR_APP_SUPPORT_ROADMAP.md`
5. `docs/V8_FINALIZATION.md`
6. `docs/API_SPEC.md`
7. `docs/DATA_MODEL.md`
8. `docs/TRIGGERS_AND_WORKFLOWS.md`
9. `tasks/v8/README.md`
10. `tasks/v9/README.md`
11. The selected `tasks/v9/*.md` task file.

## V9 Direction

V9 should mature the platform into an enterprise-ready product without weakening the module boundaries established in V1 through V8.

Recommended V9 order:

1. Workspace and tenant foundation.
2. Workspace-aware identity and membership.
3. SSO foundation.
4. Advanced RBAC/ABAC policy model.
5. Data retention and legal hold foundation.
6. Backup/restore and export administration.
7. White labeling and workspace branding.
8. Localization foundation.
9. Custom domains.
10. Compliance/audit administration.

## Scope Boundaries

Do:

- Keep enterprise ownership, identity, policy, retention, branding, localization, domains, and compliance as separate modules.
- Preserve backend authorization as the source of truth.
- Keep existing single-workspace development behavior working during migration.
- Add schema migrations only with documented migration notes.
- Add tests for permission, ownership, identity, retention, and audit behavior.

Do not:

- Rebuild forms, records, reports, dashboards, integrations, triggers, workflows, or printing as one giant enterprise module.
- Bypass existing permissions during workspace migration.
- Add SSO before workspace/user ownership boundaries are clear.
- Add custom domains before tenant/workspace routing and branding rules are explicit.
- Add destructive retention behavior without dry-run, audit, and recovery strategy.

## Verification Commands

Run these before committing implementation tasks:

```bash
dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
dotnet build src/api/TicketingPlatform.Api.csproj
cd src/app
npm test
npm run build
```

Run `git diff --check` before every commit.
