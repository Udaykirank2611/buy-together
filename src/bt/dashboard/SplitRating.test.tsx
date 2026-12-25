import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { RouteBase } from "@/bt/router";
import { demoSession, makeSeed, snapshot } from "../data";
import { STORE, storedDemo } from "../data/demo";
import Dashboard from "./Dashboard";

vi.mock("@/integrations/supabase/client", () => ({ supabase: null }));

beforeAll(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
});

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

function setup() {
  const data = makeSeed();
  const [offer, next] = data.offers;
  const buyer = data.profiles[0];
  const owner = data.profiles.find((p) => p.id === offer.ownerId)!;
  offer.status = "Full";
  offer.joined = 2;
  next.ownerId = owner.id;
  data.offers = [offer, next];
  data.offerMembers = [
    { offerId: offer.id, userId: owner.id, pieces: 1 },
    { offerId: offer.id, userId: buyer.id, pieces: 1 },
    { offerId: next.id, userId: owner.id, pieces: 1 },
  ];
  localStorage.setItem(STORE, JSON.stringify(data));
  return { owner, buyer, offer, next };
}

async function open(user: string | null, path: string) {
  await demoSession(user);
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: "/dashboard/$",
    component: () => (
      <RouteBase base="/dashboard">
        <Dashboard />
      </RouteBase>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

async function rate(name: string, stars: number) {
  const form = within(await screen.findByRole("form", { name: "Rate " + name }));
  const submit = form.getByRole("button", { name: "Submit rating" });
  expect(submit).toBeDisabled();
  fireEvent.click(form.getByRole("radio", { name: stars + " stars" }));
  fireEvent.click(submit);
  expect(await form.findByRole("status")).toHaveTextContent(
    "You gave " + stars + " out of 5 stars",
  );
  expect(form.queryByRole("button")).toBeNull();
}

it("completes a full split, rates in both directions and shows the public score on a new listing", async () => {
  const { owner, buyer, offer, next } = setup();
  const seller = await open(owner.id, "/dashboard/my-offers");
  fireEvent.click(await screen.findByRole("button", { name: "Mark as completed" }));
  fireEvent.click(await screen.findByRole("button", { name: "Confirm completion" }));
  await rate(buyer.name, 5);
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Completed (1)" }));
  await waitFor(() => expect(screen.queryByText(next.title)).toBeNull());
  expect(screen.getByText(offer.title)).toBeVisible();
  expect(snapshot().ratings[buyer.id]).toEqual({ average: 5, count: 1 });
  seller.unmount();

  const notification = storedDemo().notifications[0];
  expect(notification.userId).toBe(buyer.id);
  const participant = await open(buyer.id, notification.link);
  await rate(owner.name, 4);
  expect(screen.getByRole("button", { name: "Joined (1)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "To rate (0)" })).toBeInTheDocument();
  participant.unmount();

  await open(null, "/dashboard/offers");
  const card = (await screen.findByText(next.title)).closest("article")!;
  expect(card).toHaveTextContent("4.0(1 rating)");
  expect(screen.queryByText(offer.title)).toBeNull();
  fireEvent.click(within(card).getByText("View details"));
  expect(await screen.findByText("4.0")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Rate this split|Mark as completed/ })).toBeNull();
});

it("keeps a full split distinct from a completed transaction for a buyer", async () => {
  const { buyer, offer } = setup();
  await open(buyer.id, "/dashboard/my-offers?tab=joined");
  expect(await screen.findByText(offer.title)).toBeVisible();
  expect(screen.queryByText("Delete split offer")).toBeNull();
  expect(screen.getByRole("button", { name: "Completed (0)" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Mark as completed|Rate this split/ })).toBeNull();
  fireEvent.click(screen.getByText("View offer"));
  expect(await screen.findByText("Not interested")).toBeVisible();
  expect(screen.queryByRole("button", { name: /Mark as completed|Rate this split/ })).toBeNull();
});

it("confirms owner deletion and tells the other buyer that the reservation was cancelled", async () => {
  const { owner, buyer, offer, next } = setup();
  await open(owner.id, "/dashboard/my-offers?tab=posted");
  const row = (await screen.findByText(offer.title)).closest("article")!;
  fireEvent.click(within(row).getByText("Delete split offer"));
  fireEvent.click(await screen.findByText("Cancel"));
  expect(screen.getByText(offer.title)).toBeVisible();
  fireEvent.click(within(row).getByText("Delete split offer"));
  fireEvent.click(await screen.findByText("Delete offer"));
  await waitFor(() => expect(screen.queryByText(offer.title)).toBeNull());
  expect(screen.getByText(next.title)).toBeVisible();
  expect(storedDemo().notifications[0]).toMatchObject({ userId: buyer.id, title: "Split offer removed" });
});
