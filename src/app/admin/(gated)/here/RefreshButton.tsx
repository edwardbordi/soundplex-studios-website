"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@realiizlabs/admin/shell";

/**
 * Who's here → Refresh (Ed, 2026-12-20): re-reads the page's server data in place. The page also
 * refreshes itself every 30 seconds while the tab is visible, so it stays current when left open.
 */
export function RefreshButton() {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") start(() => router.refresh());
    }, 30_000);
    return () => clearInterval(id);
  }, [router]);

  return (
    <Button variant="secondary" size="sm" disabled={pending} onClick={() => start(() => router.refresh())}>
      {pending ? "Refreshing…" : "Refresh"}
    </Button>
  );
}
