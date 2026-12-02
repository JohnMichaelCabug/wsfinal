"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarIcon,
  CloseIcon,
  DashboardIcon,
  LogoMark,
  MegaphoneIcon,
  MenuIcon,
  NetworkIcon,
  QrIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/Icons";
import { cn } from "@/lib/format";

const workspaceLinks = [
  { href: "/", label: "Overview", icon: DashboardIcon },
  { href: "/events", label: "Events", icon: CalendarIcon },
  { href: "/participants", label: "Participants", icon: UsersIcon },
  { href: "/registrations", label: "Registrations", icon: TicketIcon },
  { href: "/attendance", label: "Attendance", icon: QrIcon },
  { href: "/announcements", label: "Announcements", icon: MegaphoneIcon },
] as const;

const systemLinks = [
  { href: "/architecture", label: "Architecture", icon: NetworkIcon },
] as const;

function webhookHost() {
  const url = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL;
  if (!url) return "not configured";
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0];
  }
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onClick,
}: {
  href: string;
  label: string;
  icon: (props: { size?: number }) => ReactNode;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn("nav-item", active && "active")}
      aria-current={active ? "page" : undefined}
    >
      <Icon size={17} />
      <span>{label}</span>
    </Link>
  );
}

function Brand({
  compact = false,
  onClick,
}: {
  compact?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href="/"
      onClick={onClick}
      className="brand"
      aria-label="NEXUS Event OS home"
    >
      <span className="brand-mark">
        <LogoMark size={27} />
      </span>
      <span>
        <span className="brand-name block">NEXUS</span>
        <span className="brand-sub block">
          {compact ? "EVENT OS" : "EVENT OS / QR ATTENDANCE"}
        </span>
      </span>
    </Link>
  );
}

function SidebarNav({
  pathname,
  onClick,
}: {
  pathname: string;
  onClick?: () => void;
}) {
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <nav aria-label="Main navigation" className="grid gap-2">
      <div className="nav-label">Workspace</div>
      <div className="nav-group">
        {workspaceLinks.map((link) => (
          <NavLink
            key={link.href}
            href={link.href}
            label={link.label}
            icon={link.icon}
            active={isActive(link.href)}
            onClick={onClick}
          />
        ))}
      </div>
      <div className="nav-label mt-2">System</div>
      <div className="nav-group">
        {systemLinks.map((link) => (
          <NavLink
            key={link.href}
            href={link.href}
            label={link.label}
            icon={link.icon}
            active={isActive(link.href)}
            onClick={onClick}
          />
        ))}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const host = webhookHost();

  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  return (
    <>
      <div className="ambient" aria-hidden="true">
        <span className="orb orb-one" />
        <span className="orb orb-two" />
        <span className="orb orb-three" />
      </div>

      <div className="shell">
        <aside className="sidebar">
          <Brand />
          <SidebarNav pathname={pathname} />

          <div className="sidebar-status">
            <div className="status-row">
              <span className={cn("status-dot", !host || host === "not configured" ? "offline" : "")} />
              {host === "not configured" ? "Webhook not set" : "Webhook configured"}
            </div>
            <p className="sidebar-endpoint" title={host}>
              {host === "not configured" ? "Add NEXT_PUBLIC_N8N_WEBHOOK_URL" : host}
            </p>
          </div>

          <div className="sidebar-footer">
            <span>WS101 / FINAL</span>
            <span className="text-[var(--neon)]">v1.0</span>
          </div>
        </aside>

        <div className="main-wrap">
          <header className="mobile-bar">
            <Brand compact />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
              aria-expanded={drawerOpen}
            >
              <MenuIcon size={19} />
            </button>
          </header>

          <main className="page-shell">
            <div key={pathname} className="page-enter">
              {children}
            </div>

            <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-5 text-[0.62rem] text-[#5c6b60]">
              <p className="font-mono uppercase tracking-[0.14em]">
                NEXUS Event OS · WS101 Final Project
              </p>
              <p className="flex items-center gap-2 font-mono uppercase tracking-[0.08em]">
                <span>Next.js</span>
                <span className="text-[var(--neon)]">→</span>
                <span>n8n</span>
                <span className="text-[var(--neon)]">→</span>
                <span>Supabase</span>
              </p>
            </footer>
          </main>
        </div>
      </div>

      {drawerOpen ? (
        <div
          className="mobile-drawer"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDrawerOpen(false);
          }}
        >
          <div className="mobile-drawer-panel">
            <div className="flex items-center justify-between">
              <Brand compact onClick={() => setDrawerOpen(false)} />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <SidebarNav pathname={pathname} onClick={() => setDrawerOpen(false)} />
            <div className="sidebar-status mt-auto">
              <div className="status-row">
                <span className={cn("status-dot", host === "not configured" && "offline")} />
                {host === "not configured" ? "Webhook not set" : "Webhook configured"}
              </div>
              <p className="sidebar-endpoint">{host}</p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
