import Link from "next/link";
import {
  ArrowRightIcon,
  DashboardIcon,
  NetworkIcon,
  QrIcon,
} from "@/components/Icons";
import { Panel } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="grid min-h-[72vh] place-items-center">
      <Panel className="w-full max-w-2xl text-center">
        <span className="eyebrow justify-center">404 / route missing</span>
        <p className="display-title gradient-text mt-2 text-[clamp(4.5rem,16vw,8rem)]">
          404
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-[-0.035em]">
          This gate does not exist.
        </h1>
        <p className="mx-auto mt-2 max-w-md text-[0.8rem] leading-relaxed text-[#8fa294]">
          The page you requested is not part of the NEXUS workspace. Head back to
          the dashboard, browse events, or open the check-in desk.
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/" className="btn btn-primary">
            <DashboardIcon size={15} />
            Dashboard
          </Link>
          <Link href="/events" className="btn btn-secondary">
            <ArrowRightIcon size={15} />
            Events
          </Link>
          <Link href="/attendance" className="btn btn-secondary">
            <QrIcon size={15} />
            Check-in desk
          </Link>
          <Link href="/architecture" className="btn btn-ghost">
            <NetworkIcon size={15} />
            Architecture
          </Link>
        </div>

        <p className="mt-5 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-[#5f7063]">
          Next.js → n8n → Supabase
        </p>
      </Panel>
    </div>
  );
}
