import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { Shell } from "@/bt/Shell";
const Contact = lazy(() => import("@/bt/landing/Contact"));

export const Route = createFileRoute("/contact")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Contact — BuyTogether" },
      { name: "description", content: "Get in touch with the BuyTogether team." },
      { property: "og:title", content: "Contact — BuyTogether" },
      { property: "og:description", content: "Get in touch with the BuyTogether team." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Page,
});

function Page() {
  return <Shell><Contact /></Shell>;
}
