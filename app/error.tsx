"use client";

import Link from "next/link";
import { useEffect } from "react";
import {
  AlertIcon,
  ArrowRightIcon,
  NetworkIcon,
  RefreshIcon,
} from "@/components/Icons";
import { Button, Panel } from "@/components/ui";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const message =
    error instanceof Error
      ? error.message
      : "An unexpected client error interrupted the page.";

  return (
    <div className="grid min-h-[72vh] place-items-center">
      <Panel className="w-full max-w-xl">
        <span className="empty-icon">
          <AlertIcon size={22} />
        </span>
        <span className="eyebrow mt-4">Runtime error</span>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
          The signal dropped.
        </h1>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-[#8fa294]">
          A page or request failed before it could finish. Retry the segment
          first. If this came from an n8n call, check that the workflow is active
          and the webhook URL is correct.
        </p>

        <pre className="code-block mt-4 max-h-40 overflow-y-auto whitespace-pre-wrap">
          {message}
        </pre>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={() => retry()}>
            <RefreshIcon size={15} />
            Try again
          </Button>
          <Link href="/" className="btn btn-secondary">
            <ArrowRightIcon size={15} />
            Back to dashboard
          </Link>
          <Link href="/architecture" className="btn btn-ghost">
            <NetworkIcon size={15} />
            Architecture
          </Link>
        </div>

        <div className="mt-4 rounded-xl border border-[rgba(200,255,61,0.12)] bg-[rgba(200,255,61,0.035)] px-3 py-2.5 text-[0.66rem] leading-relaxed text-[#8a9c8d]">
          Demo checklist: n8n workflow is <strong>Active</strong>, the URL ends
          in <code className="inline-code">/webhook/nexus-events</code>, and the
          Supabase credential is attached to every Supabase node.
        </div>
      </Panel>
    </div>
  );
}
