import { lazy } from "react";
import { Home, Ticket, BarChart3 } from "lucide-react";
import type { PlatformModule } from "../../platform/moduleRegistry";
const Tickets = lazy(() =>
  import("../../features/ticketing/pages/TicketsPage").then((module) => ({
    default: module.TicketsPage,
  })),
);
const Overview = lazy(() =>
  import("../../features/ticketing/pages/TicketDashboard").then((module) => ({
    default: module.TicketDashboard,
  })),
);
const Reports = lazy(() =>
  import("../../features/ticketing/pages/TicketReports").then((module) => ({
    default: module.TicketReports,
  })),
);
export const ticketingModule: PlatformModule = {
  id: "app.ticketing",
  name: "Ticketing",
  owner: "app",
  order: 0,
  routes: [
    { index: true, element: <Overview />, permission: "tickets.view" },
    {
      path: "/ticket-overview",
      element: <Overview />,
      permission: "tickets.view",
    },
    { path: "/tickets", element: <Tickets />, permission: "tickets.view" },
    {
      path: "/ticket-reports",
      element: <Reports />,
      permission: "tickets.view",
    },
  ],
  navigation: [
    {
      label: "Overview",
      path: "/",
      icon: Home,
      order: 0,
      permission: "tickets.view",
    },
    {
      label: "Tickets",
      path: "/tickets",
      icon: Ticket,
      order: 1,
      permission: "tickets.view",
    },
    {
      label: "Ticket reports",
      path: "/ticket-reports",
      icon: BarChart3,
      order: 2,
      permission: "tickets.view",
    },
  ],
};
