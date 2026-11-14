import { useState } from "react";
export function readSavedView<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T,
): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return validate(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
// Preference storage failures never prevent working with the underlying data.
export function useSavedView<T>(
  key: string,
  fallback: T,
  validate: (value: unknown) => value is T,
) {
  const [saved, setSaved] = useState(() =>
    readSavedView(key, fallback, validate),
  );
  return {
    saved,
    save: (value: T) => {
      localStorage.setItem(key, JSON.stringify(value));
      setSaved(value);
    },
  };
}
