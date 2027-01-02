import {
  BarChart3,
  BookOpen,
  Home,
  Moon,
  Plane,
  PlaneTakeoff,
  Sun,
  UserCircle2,
  type LucideIcon,
} from "lucide-react";
import { APP_NAME } from "../lib/brand";
import { BrandMark } from "./ui/BrandMark";

export type Tab = "dashboard" | "logbook" | "aircraft" | "reports" | "profile";

const tabs: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "dashboard", label: "Home", icon: Home },
  { id: "logbook", label: "Logbook", icon: BookOpen },
  { id: "aircraft", label: "Aircraft", icon: Plane },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "profile", label: "Profile", icon: UserCircle2 },
];

interface Props {
  active: Tab;
  onChange: (tab: Tab) => void;
  onLogFlight: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function Nav({ active, onChange, onLogFlight, theme, onToggleTheme }: Props) {
  const ThemeIcon = theme === "dark" ? Sun : Moon;
  const themeLabel = theme === "dark" ? "Light mode" : "Dark mode";
  const phoneTab = ({ id, label, icon: Icon }: (typeof tabs)[number]) => (
    <button
      key={id}
      onClick={() => onChange(id)}
      aria-current={active === id ? "page" : undefined}
      className={`flex flex-1 cursor-pointer flex-col items-center gap-1 pt-3 pb-2.5 text-xs font-medium ${
        active === id ? "text-[var(--rail-active)]" : "text-[var(--rail-text)]"
      }`}
    >
      <Icon size={20} aria-hidden />
      {label}
    </button>
  );

  return (
    <>
      <header className="flex items-center gap-2.5 bg-[var(--rail)] py-1.5 pr-1 pl-4 text-white sm:hidden">
        <BrandMark className="h-5" />
        <span className="flex-1 font-semibold whitespace-nowrap">{APP_NAME}</span>
        <button
          onClick={onToggleTheme}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[var(--rail-text)]"
          aria-label={themeLabel}
        >
          <ThemeIcon size={18} />
        </button>
        <button
          onClick={() => onChange("profile")}
          aria-label="Profile"
          aria-current={active === "profile" ? "page" : undefined}
          className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg ${active === "profile" ? "text-[var(--rail-active)]" : "text-[var(--rail-text)]"}`}
        >
          <UserCircle2 size={22} />
        </button>
      </header>

      {/* Computer and tablet: a menu down the left side. */}
      <nav
        aria-label="Main"
        className="fixed inset-y-0 left-0 z-40 hidden w-24 flex-col overflow-y-auto bg-[var(--rail)] py-5 sm:flex"
      >
        <span className="mb-5 flex flex-col items-center gap-2 text-center text-xs leading-tight font-semibold text-white">
          <BrandMark className="h-6" />
          {APP_NAME}
        </span>
        <button
          onClick={onLogFlight}
          className="mx-2 mb-3 flex cursor-pointer flex-col items-center gap-1 rounded-xl bg-[var(--action)] py-2.5 text-xs font-semibold text-white hover:brightness-110"
        >
          <PlaneTakeoff size={22} aria-hidden />
          Log a flight
        </button>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={active === id ? "page" : undefined}
            className={`relative flex cursor-pointer flex-col items-center gap-1 py-3 text-xs font-medium -outline-offset-2! ${
              active === id
                ? "text-[var(--rail-active)]"
                : "text-[var(--rail-text)] hover:text-white"
            }`}
          >
            {active === id && (
              <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r bg-[var(--rail-active)]" />
            )}
            <Icon size={22} aria-hidden />
            {label}
          </button>
        ))}
        <button
          onClick={onToggleTheme}
          className="mt-auto flex cursor-pointer flex-col items-center gap-1 py-3 text-xs font-medium text-[var(--rail-text)] -outline-offset-2! hover:text-white"
        >
          <ThemeIcon size={20} aria-hidden />
          {themeLabel}
        </button>
      </nav>

      {/* Phone: logging a flight sits under the thumb; Profile is at the top. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex bg-[var(--rail)] pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {tabs.slice(0, 2).map(phoneTab)}
        <button
          onClick={onLogFlight}
          className="flex flex-1 cursor-pointer flex-col items-center gap-1 pb-2.5 text-xs font-semibold whitespace-nowrap text-white"
        >
          <span className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full border-4 border-[var(--rail)] bg-[var(--action)]">
            <PlaneTakeoff size={24} aria-hidden />
          </span>
          Log flight
        </button>
        {tabs.slice(2, 4).map(phoneTab)}
      </nav>
    </>
  );
}
