import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Admin from "@/bt/admin/Admin";
import { api, demoId, demoSession, makeSeed, snapshot } from "@/bt/data";
import { STORE } from "@/bt/data/demo";
import { RouteBase } from "@/bt/router";

vi.mock("@/integrations/supabase/client", () => ({ supabase: null }));

function openAdmin() {
  const root = createRootRoute();
  const admin = createRoute({
    getParentRoute: () => root,
    path: "/admin/$",
    component: () => (
      <RouteBase base="/admin">
        <Admin />
      </RouteBase>
    ),
  });
  const login = createRoute({
    getParentRoute: () => root,
    path: "/login",
    component: () => <h1>Test login</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([admin, login]),
    history: createMemoryHistory({ initialEntries: ["/admin/cars"] }),
  });
  render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  return router;
}

describe("car administration", () => {
  beforeAll(() => {
    // jsdom does not implement the native dialog open/close lifecycle.
    Object.defineProperties(HTMLDialogElement.prototype, {
      close: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = false;
        },
      },
      showModal: {
        configurable: true,
        value(this: HTMLDialogElement) {
          this.open = true;
        },
      },
    });
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("preserves the admin destination through sign-in", async () => {
    await demoSession(null);
    const router = openAdmin();
    await screen.findByRole("heading", { name: "Test login" });
    expect(new URLSearchParams(router.state.location.searchStr).get("next")).toBe("/admin/cars");
  });

  it("keeps a regular buyer out of the operations console", async () => {
    await demoSession(demoId(1, 0));
    openAdmin();
    expect(
      await screen.findByRole("heading", {
        name: "Administrator access required",
      }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Sign in with another account" })).toHaveAttribute(
      "href",
      "/login?next=%2Fadmin%2Fcars",
    );
    expect(screen.queryByRole("heading", { name: "Car management" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Operations navigation" })).toBeNull();
  });

  it("finds cars across cities and records the administrator’s confirmed group closure", async () => {
    const seed = makeSeed();
    const [first, second] = seed.groups.filter((group) => group.category === "Cars");
    const motorcycle = seed.groups.find((group) => group.category === "Bikes and Scooters")!;
    seed.groups = [
      { ...first, title: "Hyderabad test sedan", city: "Hyderabad" },
      { ...second, title: "Pune test SUV", city: "Pune" },
      { ...motorcycle, title: "Pune test motorcycle", city: "Pune" },
    ];
    localStorage.setItem(STORE, JSON.stringify(seed));
    await demoSession(demoId(1, 1));
    openAdmin();
    await screen.findByRole("heading", { name: "Car management" });
    expect(screen.getByText("Hyderabad test sedan")).toBeVisible();
    expect(screen.getByText("Pune test SUV")).toBeVisible();
    expect(screen.queryByText("Pune test motorcycle")).toBeNull();
    const search = screen.getByRole("searchbox", { name: "Search cars" });
    fireEvent.change(search, { target: { value: "Pune test SUV" } });
    expect(screen.queryByText("Hyderabad test sedan")).toBeNull();
    expect(screen.getByText("Pune test SUV")).toBeVisible();
    const listing = screen.getByRole("article", { name: "Pune test SUV" });
    fireEvent.click(within(listing).getByRole("button", { name: "Manage car" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Close group",
      }),
    );
    const confirmation = await screen.findByRole("dialog");
    expect(snapshot().groups.find((group) => group.id === second.id)?.status).not.toBe("Closed");
    fireEvent.click(within(confirmation).getByRole("button", { name: "Confirm change" }));
    await waitFor(() =>
      expect(snapshot().groups.find((group) => group.id === second.id)?.status).toBe("Closed"),
    );
    expect(
      snapshot().auditLogs.some(
        (entry) => entry.targetId === second.id && entry.action === "closeGroup",
      ),
    ).toBe(true);
  });

  it("records a dealer quotation for the car selected by the administrator", async () => {
    const seed = makeSeed();
    const [first, second] = seed.groups.filter((group) => group.category === "Cars");
    seed.groups = [first, second].map((group) => ({
      ...group,
      status: "Negotiating",
      joined: group.capacity,
    }));
    seed.quotes = [];
    const dealer = seed.dealers.find((item) => item.status === "verified")!;
    const adminId = demoId(1, 1);
    localStorage.setItem(STORE, JSON.stringify(seed));
    await demoSession(adminId);
    openAdmin();
    const selected = await screen.findByRole("article", { name: second.title });
    fireEvent.click(within(selected).getByRole("button", { name: "Manage car" }));
    fireEvent.click(
      within(await screen.findByRole("dialog", { name: second.title })).getByRole("button", {
        name: "Record quotation",
      }),
    );
    const form = within(await screen.findByRole("dialog", { name: "Record a dealer quotation" }));
    expect(form.getByRole("combobox", { name: /Buying group accepting quotations/ })).toHaveValue(
      second.id,
    );

    const expiry = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    for (const [label, value] of [
      ["Verified dealership", dealer.id],
      ["Base price (₹)", "800000"],
      ["Discount (₹)", "60000"],
      ["Additional charges (₹)", "2500"],
      ["Taxes (₹)", "0"],
      ["Insurance (₹)", "1500"],
      ["Valid until", expiry],
      ["Minimum buyers", "1"],
      ["Terms and insurance assumptions", "Registration is included."],
    ]) {
      fireEvent.change(form.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(form.getByRole("button", { name: "Save quotation" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const persisted: typeof seed = JSON.parse(localStorage.getItem(STORE)!);
    expect(persisted.quotes).toEqual([
      expect.objectContaining({ groupId: second.id, dealerId: dealer.id, finalAmount: 744000 }),
    ]);
    expect(persisted.groups.find((group) => group.id === second.id)?.status).toBe(
      "Quotes Received",
    );
    expect(persisted.groups.find((group) => group.id === first.id)?.status).toBe("Negotiating");
    expect(persisted.auditLogs).toContainEqual(
      expect.objectContaining({ actorId: adminId, targetId: second.id, action: "addQuote" }),
    );
  });

  it("saves edited car details without changing membership", async () => {
    const seed = makeSeed();
    const car = seed.groups.find((group) => group.category === "Cars")!;
    seed.groups = [car];
    localStorage.setItem(STORE, JSON.stringify(seed));
    await demoSession(demoId(1, 1));
    openAdmin();
    const row = await screen.findByRole("article", { name: car.title });
    fireEvent.click(within(row).getByRole("button", { name: "Manage car" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: /edit car details/i }),
    );
    const form = within(await screen.findByRole("dialog", { name: /edit car details/i }));
    fireEvent.change(form.getByLabelText(/car title/i), { target: { value: "Updated car model" } });
    fireEvent.click(form.getByRole("button", { name: /save changes/i }));
    await screen.findByRole("article", { name: "Updated car model" });
    expect(snapshot().groups.find((group) => group.id === car.id)).toMatchObject({
      ownerId: car.ownerId,
      joined: car.joined,
      capacity: car.capacity,
      status: car.status,
    });
  });

  it("shows the submitted phone and includes legacy members without a phone", async () => {
    const seed = makeSeed();
    const car = seed.groups.find((group) => group.category === "Cars")!;
    seed.groups = [car];
    const buyer = seed.profiles.find((p) => p.id !== car.ownerId && p.id !== demoId(1, 1))!;
    const legacyBuyer = seed.profiles.find(
      (p) => p.id !== car.ownerId && p.id !== buyer.id && p.id !== demoId(1, 1),
    )!;
    seed.groupMembers = seed.groupMembers.filter((member) => member.groupId !== car.id);
    seed.groupMembers.push(
      { groupId: car.id, userId: car.ownerId },
      { groupId: car.id, userId: legacyBuyer.id },
    );
    Object.assign(car, { status: "Recruiting", joined: 2, capacity: 5 });
    localStorage.setItem(STORE, JSON.stringify(seed));
    await demoSession(buyer.id);
    await api.join("group", car.id, "+12025550137");
    await demoSession(demoId(1, 1));
    openAdmin();
    const row = await screen.findByRole("article", { name: car.title });
    fireEvent.click(within(row).getByRole("button", { name: "Manage car" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: /interested buyers/i }),
    );
    const people = within(await screen.findByRole("dialog", { name: /interested buyers/i }));
    expect(await people.findByText(buyer.name)).toBeVisible();
    expect(people.getByText(legacyBuyer.name)).toBeVisible();
    expect(await people.findByRole("link", { name: /202.*555.*0137/ })).toHaveAttribute(
      "href",
      "tel:+12025550137",
    );
    expect(people.getByText("Not provided")).toBeVisible();
  });
});
