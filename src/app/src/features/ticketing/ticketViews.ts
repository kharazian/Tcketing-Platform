import { useState } from "react";
import { defaultTicketQuery, isTicketQuery, type TicketQuery } from "./types";
import {
  AUTO_REFRESH_SECONDS,
  type AutoRefreshSeconds,
} from "../../components/shared/useRefresh";
export const ticketColumnIds = [
  "number",
  "subject",
  "status",
  "priority",
  "requester",
  "assignee",
  "updatedAt",
  "category",
  "createdAt",
  "dueAt",
  "description",
];
export interface TicketViewState {
  query: TicketQuery;
  columns: string[];
  hidden: string[];
  refresh: AutoRefreshSeconds;
}
export interface SavedTicketView {
  id: string;
  name: string;
  state: TicketViewState;
}
interface StoredViews {
  version: 2;
  defaultId: string | null;
  items: SavedTicketView[];
}
export const defaultTicketView = (): TicketViewState => ({
  query: { ...defaultTicketQuery },
  columns: [...ticketColumnIds],
  hidden: ["category", "createdAt", "dueAt", "description"],
  refresh: 0,
});
export const ticketSystemViews = [
  { id: "all", name: "All tickets", status: "" },
  { id: "open", name: "Open tickets", status: "open" },
  { id: "waiting", name: "Waiting", status: "waiting" },
  { id: "resolved", name: "Resolved", status: "resolved" },
];
export function normalizeTicketView(value: unknown): TicketViewState | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as TicketViewState;
  if (
    !isTicketQuery(candidate.query) ||
    !Array.isArray(candidate.columns) ||
    !Array.isArray(candidate.hidden) ||
    !(AUTO_REFRESH_SECONDS as readonly number[]).includes(candidate.refresh)
  )
    return null;
  const columns = [
    ...new Set(candidate.columns.filter((id) => ticketColumnIds.includes(id))),
    ...ticketColumnIds.filter((id) => !candidate.columns.includes(id)),
  ];
  const hidden = [
    ...defaultTicketView().hidden.filter(
      (id) => !candidate.columns.includes(id) && !candidate.hidden.includes(id),
    ),
    ...new Set(
      candidate.hidden.filter(
        (id) => id !== "number" && ticketColumnIds.includes(id),
      ),
    ),
  ];
  return {
    query: { ...candidate.query, page: 1 },
    columns,
    hidden,
    refresh: candidate.refresh,
  };
}
export function readTicketViews(key: string, legacyKey: string): StoredViews {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      data &&
      typeof data === "object" &&
      "version" in data &&
      data.version === 2 &&
      "items" in data &&
      Array.isArray(data.items)
    ) {
      const seen = new Set<string>();
      const items: SavedTicketView[] = [];
      for (const item of data.items.slice(0, 50)) {
        if (
          !item ||
          typeof item.id !== "string" ||
          typeof item.name !== "string" ||
          !item.name.trim() ||
          item.name.length > 80 ||
          seen.has(item.id) ||
          ticketSystemViews.some((view) => view.id === item.id)
        )
          continue;
        const state = normalizeTicketView(item.state);
        if (state) {
          seen.add(item.id);
          items.push({ id: item.id, name: item.name, state });
        }
      }
      const id = "defaultId" in data ? data.defaultId : null;
      return {
        version: 2,
        defaultId: typeof id === "string" && seen.has(id) ? id : null,
        items,
      };
    }
    const legacy: unknown = JSON.parse(
      localStorage.getItem(legacyKey) ?? "null",
    );
    if (isTicketQuery(legacy))
      return {
        version: 2,
        defaultId: "my-default",
        items: [
          {
            id: "my-default",
            name: "My default",
            state: { ...defaultTicketView(), query: { ...legacy, page: 1 } },
          },
        ],
      };
  } catch {
    /* Storage is optional; malformed preferences cannot prevent opening tickets. */
  }
  return { version: 2, defaultId: null, items: [] };
}
const comparable = (state: TicketViewState) =>
  JSON.stringify({ ...state, query: { ...state.query, page: 1 } });
export function useTicketViews(scope: string, legacyKey: string) {
  const key = `ticketing.views.v2.${scope}`;
  const autoKey = `ticketing.autoRefresh.${scope}`;
  const systemDefault = () => {
    let refresh: AutoRefreshSeconds = 0;
    try {
      const value = Number(localStorage.getItem(autoKey) ?? 0);
      if ((AUTO_REFRESH_SECONDS as readonly number[]).includes(value))
        refresh = value as AutoRefreshSeconds;
    } catch {}
    return { ...defaultTicketView(), refresh };
  };
  const [stored, setStored] = useState(() => readTicketViews(key, legacyKey));
  const [currentId, setCurrentId] = useState(stored.defaultId ?? "all");
  const [state, setState] = useState<TicketViewState>(
    () =>
      stored.items.find((view) => view.id === stored.defaultId)?.state ??
      systemDefault(),
  );
  const current =
    stored.items.find((view) => view.id === currentId) ??
    ticketSystemViews.find((view) => view.id === currentId)!;
  const baseline =
    "state" in current
      ? current.state
      : {
          ...systemDefault(),
          query: { ...defaultTicketQuery, status: current.status },
        };
  function persist(next: StoredViews) {
    localStorage.setItem(key, JSON.stringify(next));
    setStored(next);
  }
  function choose(id: string) {
    const saved = stored.items.find((view) => view.id === id);
    const system = ticketSystemViews.find((view) => view.id === id);
    if (!saved && !system) return;
    setState(
      saved
        ? { ...saved.state, query: { ...saved.state.query, page: 1 } }
        : {
            ...systemDefault(),
            query: { ...defaultTicketQuery, status: system!.status },
          },
    );
    setCurrentId(id);
  }
  function nameAvailable(name: string, except?: string) {
    if (!name.trim() || name.trim().length > 80)
      throw new Error("Use a view name of 1–80 characters.");
    if (
      stored.items.some(
        (view) =>
          view.id !== except &&
          view.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase(),
      )
    )
      throw new Error("You already have a view with that name.");
  }
  return {
    state,
    setState,
    currentId,
    currentName: current.name,
    dirty: comparable(state) !== comparable(baseline),
    items: stored.items,
    defaultId: stored.defaultId,
    choose,
    patch: (query: Partial<TicketQuery>) =>
      setState((current) => ({
        ...current,
        query: { ...current.query, ...query, page: query.page ?? 1 },
      })),
    setAuto: (refresh: AutoRefreshSeconds) => {
      try {
        localStorage.setItem(autoKey, String(refresh));
      } catch {
        /* A private browser can still refresh this session. */
      }
      setState((current) => ({ ...current, refresh }));
    },
    reset: () => {
      setState({ ...baseline, query: { ...baseline.query, page: 1 } });
    },
    save: () => {
      const existing = stored.items.find((view) => view.id === currentId);
      const id = existing?.id ?? "my-default";
      const name = existing?.name ?? "My default";
      const view = {
        id,
        name,
        state: { ...state, query: { ...state.query, page: 1 } },
      };
      persist({
        ...stored,
        defaultId: existing ? stored.defaultId : id,
        items: [...stored.items.filter((item) => item.id !== id), view],
      });
      setCurrentId(id);
    },
    saveAs: (name: string) => {
      nameAvailable(name);
      if (stored.items.length >= 50)
        throw new Error("You can save up to 50 views.");
      const id = crypto.randomUUID();
      persist({
        ...stored,
        items: [
          ...stored.items,
          {
            id,
            name: name.trim(),
            state: { ...state, query: { ...state.query, page: 1 } },
          },
        ],
      });
      setCurrentId(id);
    },
    rename: (id: string, name: string) => {
      nameAvailable(name, id);
      persist({
        ...stored,
        items: stored.items.map((view) =>
          view.id === id ? { ...view, name: name.trim() } : view,
        ),
      });
    },
    remove: (id: string) => {
      persist({
        ...stored,
        defaultId: stored.defaultId === id ? null : stored.defaultId,
        items: stored.items.filter((view) => view.id !== id),
      });
      if (currentId === id) {
        setCurrentId("all");
        setState(systemDefault());
      }
    },
    setDefault: (id: string) =>
      persist({ ...stored, defaultId: stored.defaultId === id ? null : id }),
  };
}
export type TicketViews = ReturnType<typeof useTicketViews>;
