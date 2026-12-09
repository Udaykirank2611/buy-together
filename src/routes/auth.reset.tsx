import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Auth = lazy(() => import("@/bt/auth/Auth"));

export const Route = createFileRoute("/auth/reset")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign in with Google — Dealationship" },
      { name: "description", content: "Continue to Dealationship with your Google account." },
      { property: "og:title", content: "Sign in with Google — Dealationship" },
      { property: "og:description", content: "Continue to Dealationship with your Google account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Auth /></Shell>;
}
