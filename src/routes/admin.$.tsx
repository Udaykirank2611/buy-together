import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { Shell } from "@/bt/Shell";
import { RouteBase } from "@/bt/router";
const Admin = lazy(() => import("@/bt/admin/Admin"));

export const Route = createFileRoute("/admin/$")({
  ssr: false,
  pendingComponent: AdminPending,
  head: () => ({
    meta: [
      { title: "Administration — Dealationship" },
      { name: "description", content: "Moderation and marketplace operations for Dealationship." },
      { property: "og:title", content: "Administration — Dealationship" },
      { property: "og:description", content: "Moderation and marketplace operations for Dealationship." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function AdminPending() {
  return (
    <main className="bt-status-page">
      <h1>Administration</h1>
      <p role="status">Opening your workspace…</p>
    </main>
  );
}

function Page() {
  return (
    <Shell>
      <RouteBase base="/admin">
        <Suspense fallback={<AdminPending />}>
          <Admin />
        </Suspense>
      </RouteBase>
    </Shell>
  );
}
