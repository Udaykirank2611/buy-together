import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { RoomAdmin } from "./RoomAdmin";
import { roomAdmin, roomModerate, type RoomAdminData } from "./api";
import { emptyRoomData } from "./model";
const auth = vi.hoisted(() => ({ admin: true }));
vi.mock("../data/store", () => ({
  useMarket: () => ({ isAdmin: auth.admin, user: { id: "admin" } }),
}));
vi.mock("../router", () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock("./api", () => ({ roomAdmin: vi.fn(), roomModerate: vi.fn() }));
const listing = emptyRoomData();
listing.basic.title = "Jubilee Hills flat";
const state: RoomAdminData = {
  counts: { total: 1, pending: 1 },
  cities: { Hyderabad: 1 },
  categories: { have_room: 1 },
  rents: {},
  reports: [{ id: "report", targetId: "listing", reason: "Misleading listing", status: "pending" }],
  audit: [],
  settings: { expiryDays: 60, categories: ["Apartment"], amenities: ["Wi-Fi"] },
  listings: [
    {
      id: "listing",
      owner_id: "owner",
      owner_name: "Poster",
      status: "pending_review",
      created_at: "",
      updated_at: "",
      expires_at: null,
      data: listing,
      is_saved: false,
      match_reasons: [],
      match_label: null,
    },
  ],
};
beforeEach(() => {
  vi.resetAllMocks();
  auth.admin = true;
  vi.mocked(roomAdmin).mockResolvedValue(state);
});
afterEach(cleanup);
function view() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RoomAdmin />
    </QueryClientProvider>,
  );
}
it("keeps the room moderation RPCs behind admin access", () => {
  auth.admin = false;
  view();
  expect(screen.getByText("Administrator access required.")).toBeVisible();
  expect(roomAdmin).not.toHaveBeenCalled();
});
it("submits corrections with their reason and handles reports and settings", async () => {
  view();
  expect(await screen.findByText("Jubilee Hills flat")).toBeVisible();
  fireEvent.click(screen.getByText("Review listing"));
  fireEvent.change(screen.getByLabelText("Moderation action"), {
    target: { value: "corrections" },
  });
  const confirm = screen.getByRole("button", { name: "Confirm · Request corrections" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Clarify the deposit." } });
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(roomModerate).toHaveBeenCalledWith("corrections", {
      id: "listing",
      note: "Clarify the deposit.",
    }),
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Resolve report" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Resolve report" }));
  await waitFor(() =>
    expect(roomModerate).toHaveBeenCalledWith("report", { id: "report", status: "resolved" }),
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "Save settings" })).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Listing expiration (days)"), { target: { value: "75" } });
  fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
  await waitFor(() =>
    expect(roomModerate).toHaveBeenCalledWith("settings", {
      expiryDays: 75,
      categories: ["Apartment"],
      amenities: ["Wi-Fi"],
    }),
  );
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});
