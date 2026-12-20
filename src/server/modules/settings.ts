import { z } from "zod";
import type { Store } from "../platform/database.ts";
import { authorize, type Actor } from "../platform/security.ts";
import { parse, stamp } from "../platform/http.ts";
const brandingDefault = {
  appName: "Ticketing Platform",
  logoText: "TP",
  logoDataUrl: null as string | null,
  primaryColor: "#2563eb",
  loginMessage: null as string | null,
  concurrencyStamp: null as string | null,
};
const workspaceDefault = {
  defaultLocale: "en-CA",
  defaultTimeZone: "America/Toronto",
  firstDayOfWeek: 0,
  concurrencyStamp: null as string | null,
};
const preferenceDefault = {
  locale: null as string | null,
  timeZone: null as string | null,
  concurrencyStamp: null as string | null,
};
const locale = z
  .string()
  .max(80)
  .refine((value) => {
    try {
      return !!new Intl.DateTimeFormat(value);
    } catch {
      return false;
    }
  }, "Invalid locale");
const timeZone = z
  .string()
  .max(100)
  .refine((value) => {
    try {
      return !!new Intl.DateTimeFormat("en", { timeZone: value });
    } catch {
      return false;
    }
  }, "Invalid timezone");
export class SettingsService {
  private readonly store: Store;
  constructor(store: Store) {
    this.store = store;
  }
  branding() {
    return this.store.setting("branding", brandingDefault);
  }
  saveBranding(actor: Actor | null, body: unknown) {
    authorize(actor, "branding.manage");
    const input = parse(
      z.object({
        appName: z.string().trim().min(1).max(120),
        logoText: z.string().min(1).max(8),
        logoDataUrl: z
          .string()
          .max(400000)
          .regex(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/)
          .nullable(),
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        loginMessage: z.string().max(240).nullable(),
        concurrencyStamp: z.string().nullable(),
      }),
      body,
    );
    stamp(this.branding().concurrencyStamp, input.concurrencyStamp);
    return this.store.transaction(() => {
      const result = this.store.saveSetting("branding", input);
      this.store.audit(actor.id, "branding_updated", "Settings", "branding");
      return result;
    });
  }
  localization(actor: Actor | null) {
    authorize(actor);
    const workspace = this.store.setting("localization", workspaceDefault);
    const user = this.store.setting(
      `localization:${actor.id}`,
      preferenceDefault,
    );
    return {
      workspace,
      user,
      effectiveLocale: user.locale ?? workspace.defaultLocale,
      effectiveTimeZone: user.timeZone ?? workspace.defaultTimeZone,
    };
  }
  saveLocalization(
    actor: Actor | null,
    scope: "workspace" | "me",
    body: unknown,
  ) {
    authorize(actor, scope === "workspace" ? "localization.manage" : undefined);
    const key =
      scope === "workspace" ? "localization" : `localization:${actor.id}`;
    const input =
      scope === "workspace"
        ? parse(
            z.object({
              defaultLocale: locale,
              defaultTimeZone: timeZone,
              firstDayOfWeek: z.number().int().min(0).max(6),
              concurrencyStamp: z.string().nullable(),
            }),
            body,
          )
        : parse(
            z.object({
              locale: locale.nullable(),
              timeZone: timeZone.nullable(),
              concurrencyStamp: z.string().nullable(),
            }),
            body,
          );
    stamp(
      this.store.setting<{ concurrencyStamp: string | null }>(key, {
        concurrencyStamp: null,
      }).concurrencyStamp,
      input.concurrencyStamp,
    );
    this.store.transaction(() => {
      this.store.saveSetting(key, input);
      this.store.audit(actor.id, "localization_updated", "Settings", scope);
    });
    return this.localization(actor);
  }
  notificationPreferences(actor: Actor | null) {
    authorize(actor);
    return this.store.setting(`notifications:${actor.id}`, {
      inAppEnabled: true,
      showUnreadBadge: true,
      updatedAt: null as string | null,
    });
  }
  saveNotificationPreferences(actor: Actor | null, body: unknown) {
    authorize(actor);
    const input = parse(
      z.object({ inAppEnabled: z.boolean(), showUnreadBadge: z.boolean() }),
      body,
    );
    return this.store.transaction(() => {
      const result = this.store.saveSetting(`notifications:${actor.id}`, {
        ...input,
        updatedAt: new Date().toISOString(),
      });
      this.store.audit(
        actor.id,
        "notification_preferences_updated",
        "User",
        actor.id,
      );
      return result;
    });
  }
}
