import { useCallback, useEffect, useRef, useState } from "react";
export interface TableNoticeInput {
  key?: string;
  text: string;
  tone: "info" | "success" | "warning" | "error";
  sticky?: boolean;
  action?: { label: string; run: () => void };
}
export interface TableNotice extends TableNoticeInput {
  id: number;
  at: number;
}
export function useTableNotices() {
  const [active, setActive] = useState<TableNotice[]>([]);
  const [history, setHistory] = useState<TableNotice[]>([]);
  const [unseen, setUnseen] = useState(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const next = useRef(0);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );
  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setActive((current) => current.filter((notice) => notice.id !== id));
  }, []);
  const clear = useCallback(
    (key: string) =>
      setActive((current) => current.filter((notice) => notice.key !== key)),
    [],
  );
  const notify = useCallback(
    (input: TableNoticeInput) => {
      const notice = {
        ...input,
        sticky:
          input.sticky ?? (input.tone === "error" || input.tone === "warning"),
        id: ++next.current,
        at: Date.now(),
      };
      setActive((current) => [
        ...current.filter((item) => !input.key || item.key !== input.key),
        notice,
      ]);
      if (
        !(input.key === "refresh" && input.tone === "info" && notice.sticky)
      ) {
        setHistory((current) => [notice, ...current].slice(0, 20));
        setUnseen((count) => count + 1);
      }
      if (
        !(input.sticky ?? (input.tone === "error" || input.tone === "warning"))
      )
        timers.current.set(
          notice.id,
          setTimeout(() => dismiss(notice.id), 4000),
        );
    },
    [dismiss],
  );
  return {
    current: active.at(-1),
    moreSticky: active
      .slice(0, -1)
      .filter((n) => n.sticky ?? (n.tone === "error" || n.tone === "warning"))
      .length,
    openNotices: active,
    history,
    unseen,
    notify,
    clear,
    dismiss,
    markSeen: () => setUnseen(0),
    clearHistory: () => {
      setHistory([]);
      setUnseen(0);
    },
  };
}
export type TableNotices = ReturnType<typeof useTableNotices>;
