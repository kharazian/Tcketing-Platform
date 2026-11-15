/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { ticketQueryKeys, keepScopedTicketPage } from "./queryKeys";
import { defaultTicketQuery } from "./types";
afterEach(cleanup);
it("partitions all ticket caches by user and workspace, including internal notes", () => {
  const a = ticketQueryKeys("alice", "workspace-1");
  const b = ticketQueryKeys("bob", "workspace-1");
  const c = ticketQueryKeys("alice", "workspace-2");
  for (const key of ["source", "summary", "recent"] as const) {
    expect(a[key]()).not.toEqual(b[key]());
    expect(a[key]()).not.toEqual(c[key]());
  }
  expect(a.list(defaultTicketQuery)).not.toEqual(b.list(defaultTicketQuery));
  expect(a.detail("legacy-1")).not.toEqual(c.detail("legacy-1"));
  expect(a.notes("legacy-1")).not.toEqual(b.notes("legacy-1"));
  expect(a.report("open")).not.toEqual(c.report("open"));
});
it("keeps pagination placeholders within a user scope but clears them on account changes", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  function Probe({ user, page }: { user: string; page: number }) {
    const keys = ticketQueryKeys(user);
    const query = useQuery({
      queryKey: keys.list({ ...defaultTicketQuery, page }),
      queryFn: () =>
        user === "alice" && page === 1
          ? Promise.resolve("Alice private result")
          : new Promise<string>(() => {}),
      placeholderData: (data, previous) =>
        keepScopedTicketPage(data, previous, keys.root),
    });
    return <p>{query.data ?? "Loading"}</p>;
  }
  const view = render(
    <QueryClientProvider client={client}>
      <Probe user="alice" page={1} />
    </QueryClientProvider>,
  );
  await screen.findByText("Alice private result");
  view.rerender(
    <QueryClientProvider client={client}>
      <Probe user="alice" page={2} />
    </QueryClientProvider>,
  );
  expect(screen.getByText("Alice private result")).toBeTruthy();
  view.rerender(
    <QueryClientProvider client={client}>
      <Probe user="bob" page={1} />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(screen.queryByText("Alice private result")).toBeNull(),
  );
  expect(screen.getByText("Loading")).toBeTruthy();
  view.unmount();
  client.clear();
});
