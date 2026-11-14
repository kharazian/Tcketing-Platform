# Source provenance

- Open Business Platform: `f48abb08bec3be7f26b1418612be4a55d8466ff5`. Independent copy of tracked frontend/backend/platform code; runtime files, credentials and Git history were not copied. C# namespaces and project names were changed to TicketingPlatform. Existing migrations are retained to preserve the tested schema foundation.
- UniOps: `3a13a05f8c3bea00233dcd0465b9fc733a1fa141`. `sales/src/platform-ui/primitives/DataTable.tsx` and its implementation dependency closure were adapted under `src/app/src/components/shared/sales/`. Pagination derives from `packages/shell/src/ui/Pagination.tsx`. Neutral/light-only utilities were mapped to OBP semantic theme tokens; shell primitives are bridged rather than duplicating the original theme.
- ABP: application services, audited entity base classes, DTOs, centralized authorization, transaction/unit-of-work boundaries, and dependency inversion inform the structure. The ABP framework is not installed.
- shadcn: locally owned composable components over accessible Radix primitives. `components.json` defines aliases and theme integration. Shared Modal and Tabs preserve their existing APIs over Radix primitives. The new Sheet uses Radix Dialog, with a portal, focus containment, accessible title/description, Escape and focus restoration. Existing OBP primitives have not all been replaced.

No finance, procurement, inventory or other UniOps business application was imported. Those source projects remain unchanged.
