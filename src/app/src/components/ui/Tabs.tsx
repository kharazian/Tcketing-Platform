import type { ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../../lib/cn";
import { useDesignTheme } from "../../context/useDesignTheme";
type ThemeTab = { label: string; value: string; content?: ReactNode };
// Existing OBP API, accessible shadcn/Radix composition, and bounded grid-item width.
export function Tabs({
  tabs,
  active,
  activeTab,
  onChange,
}: {
  tabs: Array<ThemeTab | string>;
  active?: string;
  activeTab?: string;
  onChange: (value: string) => void;
}) {
  const { palette } = useDesignTheme();
  const items = tabs.map((tab) =>
    typeof tab === "string" ? { label: tab, value: tab } : tab,
  );
  const selected = active ?? activeTab ?? items[0]?.value;
  return (
    <TabsPrimitive.Root
      className="min-w-0 max-w-full"
      value={selected}
      onValueChange={onChange}
    >
      <TabsPrimitive.List
        aria-label="Sections"
        className="flex flex-wrap gap-2 rounded-xl bg-muted/60 p-1"
      >
        {items.map((tab) => (
          <TabsPrimitive.Trigger
            key={tab.value}
            value={tab.value}
            className={cn(
              "min-h-10 rounded-lg px-3 py-2 text-sm font-bold outline-none transition focus-visible:ring-2 focus-visible:ring-primary",
              selected === tab.value
                ? `bg-card ${palette.primaryText} shadow-soft`
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {items.map((tab) =>
        tab.content ? (
          <TabsPrimitive.Content
            key={tab.value}
            value={tab.value}
            className="mt-4 min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {tab.content}
          </TabsPrimitive.Content>
        ) : null,
      )}
    </TabsPrimitive.Root>
  );
}
