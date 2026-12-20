import { lazy } from "react";
import { Activity } from "lucide-react";
import type { PlatformModule } from "../../platform/moduleRegistry";
const LogsPage = lazy(() =>
  import("../../features/core/LogsPage").then((module) => ({
    default: module.LogsPage,
  })),
);
export const logsModule: PlatformModule = {
  id: "core.logs",
  name: "Logs",
  owner: "core",
  order: 75,
  routes: [{ path: "/logs", element: <LogsPage />, permission: "logs.view" }],
  navigation: [
    {
      label: "Request logs",
      path: "/logs",
      icon: Activity,
      order: 75,
      permission: "logs.view",
    },
  ],
};
