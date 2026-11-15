import { useCallback, useEffect, useRef, useState } from "react";

export const AUTO_REFRESH_SECONDS = [0, 30, 60, 300] as const;
export type AutoRefreshSeconds = (typeof AUTO_REFRESH_SECONDS)[number];
export interface RefreshComparison {
  text: string | null;
  highlight?: ReadonlySet<string | number>;
}
interface RefreshQuery<D> {
  data: D | undefined;
  dataUpdatedAt: number;
  isFetching: boolean;
  refetch: () => Promise<{ data?: D; isError: boolean; error?: unknown }>;
}
interface Feedback extends RefreshComparison {
  error?: boolean;
}

/** Shared manual/automatic refresh. Each query scope owns its feedback and highlights. */
export function useRefresh<D>(
  query: RefreshQuery<D>,
  scope: string,
  compare?: (before: D, after: D) => RefreshComparison,
) {
  const [auto, setAuto] = useState<AutoRefreshSeconds>(0);
  const [state, setState] = useState<{
    scope: string;
    busy: boolean;
    feedback?: Feedback;
  }>({ scope, busy: false });
  const latest = useRef({ query, scope, compare });
  latest.current = { query, scope, compare };
  const active = useRef(false);
  const flight = useRef<symbol | null>(null);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      clearTimeout(highlightTimer.current);
    };
  }, []);
  // Invalidates work from a prior query, even if the user returns to the same key later.
  useEffect(() => {
    flight.current = null;
    clearTimeout(highlightTimer.current);
    setState({ scope, busy: false });
  }, [scope]);

  const refresh = useCallback(async () => {
    const start = latest.current;
    if (!active.current || flight.current || start.query.isFetching) return;
    const token = Symbol();
    flight.current = token;
    clearTimeout(highlightTimer.current);
    setState({
      scope: start.scope,
      busy: true,
      feedback: { text: "Updating…" },
    });
    const current = () =>
      active.current &&
      latest.current.scope === start.scope &&
      flight.current === token;
    try {
      const result = await start.query.refetch();
      if (result.isError) throw result.error ?? new Error("Please try again.");
      if (!current()) return;
      const diff =
        start.query.data !== undefined &&
        result.data !== undefined &&
        start.compare
          ? start.compare(start.query.data, result.data)
          : undefined;
      setState({
        scope: start.scope,
        busy: false,
        feedback: {
          text:
            diff?.text ??
            (start.query.data !== undefined && start.compare
              ? "Up to date: no changes"
              : "Updated."),
          highlight: diff?.highlight,
        },
      });
      highlightTimer.current = setTimeout(() => {
        if (active.current && latest.current.scope === start.scope)
          setState((value) => ({
            ...value,
            feedback: value.feedback && {
              ...value.feedback,
              highlight: undefined,
            },
          }));
      }, 2000);
    } catch (error) {
      if (current())
        setState({
          scope: start.scope,
          busy: false,
          feedback: {
            error: true,
            text: `Refresh failed: ${error instanceof Error ? error.message : "Please try again."}`,
          },
        });
    } finally {
      if (flight.current === token) flight.current = null;
    }
  }, []);

  // Sequential scheduling avoids overlapping requests and stops polling in hidden tabs.
  useEffect(() => {
    if (!auto) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const visible = () =>
      document.visibilityState !== "hidden" && navigator.onLine !== false;
    const plan = (delay: number) => {
      clearTimeout(timer);
      if (!stopped && visible())
        timer = setTimeout(async () => {
          if (stopped || !visible()) return;
          await refresh();
          if (!stopped) plan(auto * 1000);
        }, delay);
    };
    const resume = () => {
      clearTimeout(timer);
      if (visible()) plan(0);
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    plan(auto * 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [auto, scope, refresh]);
  const current = state.scope === scope ? state : undefined;
  return {
    refresh,
    auto,
    setAuto,
    busy: !!current?.busy || query.isFetching,
    feedback: current?.feedback,
    updatedAt: query.dataUpdatedAt,
    highlight: current?.feedback?.highlight,
  };
}
