import { Bell, Menu, Moon, Search, Settings, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import type { NavigationItem } from "../../config/appNavigation";
import { appBranding } from "../../config/branding";
import { useDesignTheme } from "../../context/useDesignTheme";
import { cn } from "../../lib/cn";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Dropdown } from "../ui/Dropdown";
import { Input } from "../ui/Input";
import { SettingsButton } from "./SettingsButton";
import { TopNav } from "./TopNav";

type UserMenuLink = {
  label: string;
  to?: string;
  onClick?: () => void;
};

const defaultUserMenu: UserMenuLink[] = [
  { label: "Profile", to: "/profile" },
  { label: "Settings", to: "/settings" },
  { label: "Sign out" }
];

function AppSettingsLink({ to }: { to: string }) {
  return (
    <Link
      className="control-transition hidden h-10 w-10 shrink-0 sm:inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card p-0 text-sm font-bold text-foreground shadow-soft outline-none hover:bg-muted focus-visible:ring-4 focus-visible:ring-primary/20 sm:w-auto sm:px-3"
      to={to}
      aria-label="Open app settings"
      title="Settings"
    >
      <Settings className="size-4 shrink-0 text-primary" />
      <span className="hidden sm:inline">Settings</span>
    </Link>
  );
}

function UserMenu({
  userName,
  userEmail,
  userMenu
}: {
  userName: string;
  userEmail: string;
  userMenu: UserMenuLink[];
}) {
  return (
    <Dropdown
      ariaLabel="Open user menu"
      closeOnContentClick
      trigger={
        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2 py-1 shadow-soft">
          <Avatar name={userName} className="size-8" />
          <span className="hidden pr-2 text-left sm:block">
            <span className="block text-sm font-bold leading-tight text-foreground">{userName}</span>
            <span className="block text-xs text-muted-foreground">{userEmail}</span>
          </span>
        </span>
      }
    >
      <div className="grid gap-1">
        {userMenu.map((item) =>
          item.to ? (
            <Link
              className="rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
              key={item.label}
              to={item.to}
            >
              {item.label}
            </Link>
          ) : (
            <button
              className="rounded-lg px-3 py-2 text-left text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
              key={item.label}
              type="button"
              onClick={item.onClick}
            >
              {item.label}
            </button>
          )
        )}
      </div>
    </Dropdown>
  );
}

function NavbarBrand({
  className,
  logoUrl,
  logoText,
  subtitle,
  title
}: {
  className?: string;
  logoUrl?: string | null;
  logoText: string;
  subtitle?: string;
  title: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      {logoUrl ? <img alt="" className="size-10 shrink-0 rounded-xl object-contain" src={logoUrl} /> : (
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-primary-foreground">{logoText}</span>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-foreground">{title}</p>
        {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
      </div>
    </div>
  );
}

function NavbarSearch({ placeholder }: { placeholder: string }) {
  return (
    <div className="relative ml-auto hidden min-w-48 max-w-xl flex-1 md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input className="rounded-full pl-10" placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

function NavbarActions({
  onThemeToggle,
  settingsHref,
  showSettingsButton,
  theme,
  notificationBadgeCount,
  userEmail,
  userMenu,
  userName
}: {
  onThemeToggle?: () => void;
  settingsHref?: string;
  showSettingsButton: boolean;
  theme?: "light" | "dark";
  notificationBadgeCount?: number;
  userEmail: string;
  userMenu: UserMenuLink[];
  userName: string;
}) {
  return (
    <>
      <Link
        className="control-transition relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card/90 text-foreground outline-none ring-primary/20 hover:bg-muted focus-visible:ring-4"
        to="/notifications"
        aria-label={notificationBadgeCount && notificationBadgeCount > 0 ? `${notificationBadgeCount} unread notifications` : "Notifications"}
        title="Notifications"
      >
        <Bell className="size-4 shrink-0" />
        {notificationBadgeCount && notificationBadgeCount > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-danger px-1.5 text-center text-xs font-bold leading-5 text-white">
            {notificationBadgeCount > 99 ? "99+" : notificationBadgeCount}
          </span>
        ) : null}
      </Link>

      {showSettingsButton ? <SettingsButton /> : null}

      {settingsHref ? <AppSettingsLink to={settingsHref} /> : null}

      {theme && onThemeToggle ? (
        <Button variant="outline" size="icon" onClick={onThemeToggle} aria-label="Toggle app theme">
          {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      ) : null}

      <UserMenu userName={userName} userEmail={userEmail} userMenu={userMenu} />
    </>
  );
}

export function Navbar({
  navigation,
  onMenuClick,
  title = appBranding.appName,
  subtitle,
  logoText = appBranding.logoText,
  logoUrl,
  searchPlaceholder = "Search...",
  showTopNav = false,
  showMobileMenuButton = false,
  showSettingsButton = false,
  settingsHref,
  onSidebarToggle,
  sidebarToggleLabel = "Toggle sidebar",
  brandClassName,
  containerClassName,
  theme,
  onThemeToggle,
  notificationBadgeCount,
  userName = "Admin User",
  userEmail = "admin@company.test",
  userMenu = defaultUserMenu
}: {
  navigation: NavigationItem[];
  onMenuClick?: () => void;
  title?: string;
  subtitle?: string;
  logoText?: string;
  logoUrl?: string | null;
  searchPlaceholder?: string;
  showTopNav?: boolean;
  showMobileMenuButton?: boolean;
  showSettingsButton?: boolean;
  settingsHref?: string;
  onSidebarToggle?: () => void;
  sidebarToggleLabel?: string;
  brandClassName?: string;
  containerClassName?: string;
  theme?: "light" | "dark";
  onThemeToggle?: () => void;
  notificationBadgeCount?: number;
  userName?: string;
  userEmail?: string;
  userMenu?: UserMenuLink[];
}) {
  const { density } = useDesignTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/84 px-3 py-3 backdrop-blur-xl sm:px-5 lg:px-6">
      <div className={cn("mx-auto flex items-center gap-3", density === "compact" && "gap-2", containerClassName)}>
        {showMobileMenuButton && onMenuClick ? (
          <Button className="shrink-0 lg:hidden" variant="outline" size="icon" onClick={onMenuClick} aria-label="Open menu">
            <Menu className="size-4" />
          </Button>
        ) : null}

        {onSidebarToggle ? (
          <Button
            className="shrink-0 max-lg:hidden"
            variant="outline"
            size="icon"
            onClick={onSidebarToggle}
            aria-label={sidebarToggleLabel}
            title={sidebarToggleLabel}
          >
            <Menu className="size-4" />
          </Button>
        ) : null}

        <NavbarBrand className={brandClassName} logoText={logoText} logoUrl={logoUrl} subtitle={subtitle} title={title} />

        <NavbarSearch placeholder={searchPlaceholder} />

        <NavbarActions
          onThemeToggle={onThemeToggle}
          settingsHref={settingsHref}
          showSettingsButton={showSettingsButton}
          theme={theme}
          notificationBadgeCount={notificationBadgeCount}
          userEmail={userEmail}
          userMenu={userMenu}
          userName={userName}
        />
      </div>

      {showTopNav && onMenuClick ? (
        <div className={cn("mx-auto mt-3 hidden lg:block", containerClassName)}>
          <TopNav navigation={navigation} onMenuClick={onMenuClick} showMobileMenuButton={false} />
        </div>
      ) : null}
    </header>
  );
}
