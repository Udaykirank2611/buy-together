import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Auth = lazy(() => import("@/bt/auth/Auth"));

export const Route = createFileRoute("/signup")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign up — Dealationship" },
      { name: "description", content: "Create a Dealationship account to start saving with other shoppers." },
      { property: "og:title", content: "Sign up — Dealationship" },
      { property: "og:description", content: "Create a Dealationship account to start saving with other shoppers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Auth /></Shell>;
}
