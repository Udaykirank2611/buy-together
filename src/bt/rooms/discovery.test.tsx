import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { RoomDetails, RoomExplore } from "./discovery";
import { roomAction, roomCatalog, roomGet, roomSearch, type RoomListing } from "./api";
import { emptyRoomData } from "./model";
import { parseRoomFilters, serializeRoomFilters } from "./RoomFilters";
import { roomQueryFromText } from "./search";

vi.mock("./api", () => ({
  roomGet: vi.fn(),
  roomSearch: vi.fn(),
  roomCatalog: vi.fn(),
  roomAction: vi.fn(),
}));
vi.mock("../data/core", () => ({ useMarket: () => ({ user: { id: "guest-member" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: null }));

const data = emptyRoomData();
data.basic.title = "Sunny shared flat";
data.basic.description = "Close to the metro.";
data.basic.availableFrom = "2027-01-01";
data.location.city = "Hyderabad";
data.location.locality = "Gachibowli";
data.costs.rentPaise = 1800000;
data.costs.occupants = 3;
const listing: RoomListing = {
  id: "room-1",
  owner_id: "owner",
  owner_name: "Poster",
  status: "published",
  created_at: "2026-11-01",
  updated_at: "2026-11-02",
  expires_at: null,
  is_saved: false,
  match_reasons: [],
  match_label: null,
  data,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(roomSearch).mockResolvedValue([]);
  vi.mocked(roomGet).mockResolvedValue({ ...listing });
  vi.mocked(roomCatalog).mockResolvedValue({
    categories: ["Apartment", "Villa"],
    amenities: ["Wi-Fi", "Kitchen"],
  });
  vi.mocked(roomAction).mockResolvedValue("success");
});
function show(path: string) {
  const root = createRootRoute();
  const explore = createRoute({
    getParentRoute: () => root,
    path: "/rooms",
    component: RoomExplore,
  });
  const detail = createRoute({
    getParentRoute: () => root,
    path: "/rooms/$id",
    component: () => <RoomDetails id={listing.id} />,
  });
  const router = createRouter({
    routeTree: root.addChildren([explore, detail]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

it("translates marketplace questions to database room filters", () => {
  expect(roomQueryFromText("Room sharing in Gachibowli")).toEqual({ q: "Gachibowli" });
  expect(roomQueryFromText("Female roommate near Hitech City")).toEqual({
    gender: "Female",
    q: "Hitech City",
  });
  expect(roomQueryFromText("Shared flat under ₹8,000")).toEqual({
    roomType: "Shared",
    maxRent: 800000,
  });
  expect(roomQueryFromText("Room near JNTU")).toEqual({ q: "JNTU" });
  expect(roomQueryFromText("2BHK roommate in Hyderabad")).toEqual({
    bhk: "2BHK",
    city: "Hyderabad",
  });
});
it("rounds search coordinates, retains multiple amenities and converts rupee inputs to paise", async () => {
  expect(
    parseRoomFilters(
      serializeRoomFilters({ lat: 17.38379, lng: 78.48382, amenities: ["Wi-Fi", "Kitchen"] }),
    ),
  ).toEqual({ lat: 17.38, lng: 78.48, amenities: ["Wi-Fi", "Kitchen"] });
  show("/rooms");
  fireEvent.click(await screen.findByRole("button", { name: "Filters" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Room filters" }));
  expect(
    within(dialog.getByLabelText("Listing type")).getByText("Roommate replacement"),
  ).toBeInTheDocument();
  expect(within(dialog.getByLabelText("Property type")).getByText("Villa")).toBeInTheDocument();
  fireEvent.change(dialog.getByLabelText("Maximum monthly rent"), { target: { value: "8000" } });
  fireEvent.click(dialog.getByLabelText("Wi-Fi"));
  fireEvent.click(dialog.getByLabelText("Kitchen"));
  fireEvent.click(dialog.getByRole("button", { name: "Show results" }));
  await waitFor(() =>
    expect(roomSearch).toHaveBeenCalledWith(
      expect.objectContaining({ maxRent: 800000, amenities: ["Wi-Fi", "Kitchen"] }),
      0,
      12,
    ),
  );
});
it("uses a manually entered city centre for nearby results when device location is unavailable", async () => {
  show("/rooms");
  fireEvent.click(await screen.findByRole("button", { name: "Nearby" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Room filters" }));
  fireEvent.change(dialog.getByLabelText("City"), { target: { value: "Pune" } });
  fireEvent.change(dialog.getByLabelText("Distance radius"), { target: { value: "5" } });
  fireEvent.click(dialog.getByRole("button", { name: "Show results" }));
  await waitFor(() => expect(roomSearch).toHaveBeenCalledWith({
    city: "Pune", lat: 18.52, lng: 73.86, sort: "nearest", radiusKm: 5,
  }, 0, 12));
});
it("sends the member’s move-in plans once and updates the interest status", async () => {
  show("/rooms/room-1");
  fireEvent.click((await screen.findAllByRole("button", { name: "I'm Interested" }))[0]);
  const dialog = within(await screen.findByRole("dialog", { name: "Send an interest request" }));
  expect(dialog.getByText("₹6,000 estimated monthly total")).toBeVisible();
  fireEvent.change(dialog.getByLabelText("Intended move-in date"), {
    target: { value: "2090-02-01" },
  });
  fireEvent.change(dialog.getByLabelText("Stay length (months)"), { target: { value: "6" } });
  vi.mocked(roomGet).mockResolvedValue({ ...listing, interest_status: "pending" });
  fireEvent.click(dialog.getByRole("button", { name: "Send interest request" }));
  await waitFor(() =>
    expect(roomAction).toHaveBeenCalledWith("interest", {
      id: listing.id,
      moveIn: "2090-02-01",
      duration: "6",
      occupation: "Prefer not to say",
      message: "",
      introduction: "",
    }),
  );
  expect((await screen.findAllByRole("link", { name: "Request pending" })).length).toBeGreaterThan(
    0,
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
