import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TravelPage } from "./TravelPage";
import { TravelWaitlist } from "./TravelWaitlist";
import { TravelAdmin } from "./TravelAdmin";
import { travelCsv, joinedMessage, parseMailLink } from "./model";
import * as api from "./api";
import { confirmTravelEmail, requestTravelEmail } from "./mail.functions";

const market = vi.hoisted(() => ({
  state: { user: null as null | { id: string; name: string }, ready: true, isAdmin: false },
}));
vi.mock("../data/store", () => ({ useMarket: () => market.state }));
vi.mock("../router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("./api", () => ({
  travelFlags: vi.fn(),
  myRegistration: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  waitlistStats: vi.fn(),
  exportEntries: vi.fn(),
}));
vi.mock("./mail.functions", () => ({ confirmTravelEmail: vi.fn(), requestTravelEmail: vi.fn() }));
const member = { id: "member", name: "Travel member" };

beforeEach(() => {
  vi.resetAllMocks();
  market.state = { user: null, ready: true, isAdmin: false };
  vi.mocked(api.travelFlags).mockResolvedValue({ landing: true, waitlist: true });
  vi.mocked(api.myRegistration).mockResolvedValue(null);
});
afterEach(cleanup);
function view(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}
describe("Travel preview and consent", () => {
  it("shows every preview as upcoming and ten destination photographs", async () => {
    view(<TravelPage />);
    expect(
      await screen.findByRole("heading", { name: "Great Journeys Are Better Together." }),
    ).toBeVisible();
    expect(screen.getByText("Coming Soon")).toBeVisible();
    expect(screen.getAllByText("Upcoming")).toHaveLength(8);
    expect(screen.getAllByRole("figure")).toHaveLength(10);
    expect(screen.getByRole("link", { name: "Notify Me When It Launches" })).toHaveAttribute(
      "href",
      "#waitlist",
    );
  });
  it("requests a guest verification email with explicit consent and preferences", async () => {
    view(<TravelWaitlist user={null} ready open link={null} />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "guest@example.invalid" },
    });
    expect(screen.getByLabelText(/Email me when/)).toBeRequired();
    fireEvent.click(screen.getByLabelText(/Email me when/));
    fireEvent.click(screen.getByText(/Choose your travel preferences/));
    fireEvent.click(screen.getByLabelText("Road trips"));
    fireEvent.click(screen.getByLabelText("Ladakh"));
    fireEvent.click(screen.getByRole("button", { name: "Notify Me When It Launches" }));
    expect(await screen.findByText(/Check your inbox/)).toBeVisible();
    expect(requestTravelEmail).toHaveBeenCalledWith({
      data: {
        action: "subscribe",
        email: "guest@example.invalid",
        consent: true,
        interests: ["Road trips"],
        destinations: ["Ladakh"],
      },
    });
    expect(screen.queryByText(joinedMessage)).toBeNull();
  });
  it("consumes a valid fragment only on confirmation", async () => {
    const link = parseMailLink("#action=subscribe&token=" + "a".repeat(64))!;
    expect(parseMailLink("#action=subscribe&token=bad")).toBeNull();
    view(<TravelWaitlist user={null} ready open link={link} />);
    expect(confirmTravelEmail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm registration" }));
    expect(await screen.findByText(joinedMessage)).toBeVisible();
    expect(confirmTravelEmail).toHaveBeenCalledWith({ data: link });
    expect(window.location.hash).toBe("#waitlist");
    window.history.replaceState({}, "", "/");
  });
  it("registers the verified account, then withdraws consent", async () => {
    vi.mocked(api.myRegistration)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ consent: true, interests: [], destinations: [] })
      .mockResolvedValue(null);
    view(<TravelWaitlist user={member} ready open link={null} />);
    fireEvent.click(await screen.findByLabelText(/Email me when/));
    fireEvent.click(screen.getByRole("button", { name: "Notify Me When It Launches" }));
    expect(await screen.findByText(joinedMessage)).toBeVisible();
    expect(api.subscribe).toHaveBeenCalledWith({ interests: [], destinations: [] }, true);
    expect(screen.queryByLabelText("Email address")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Unsubscribe from launch notifications" }));
    expect(
      await screen.findByText("You have unsubscribed from travel launch notifications."),
    ).toBeVisible();
    expect(api.unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("keeps guest unsubscribe available when registration closes", async () => {
    view(<TravelWaitlist user={null} ready open={false} link={null} />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "guest@example.invalid" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Email my unsubscribe link" }));
    await waitFor(() =>
      expect(requestTravelEmail).toHaveBeenCalledWith({
        data: {
          action: "unsubscribe",
          email: "guest@example.invalid",
          consent: false,
          interests: [],
          destinations: [],
        },
      }),
    );
  });
  it("shows a delivery failure without claiming subscription", async () => {
    vi.mocked(requestTravelEmail).mockRejectedValue(new Error("Email unavailable"));
    view(<TravelWaitlist user={null} ready open link={null} />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "guest@example.invalid" },
    });
    fireEvent.click(screen.getByLabelText(/Email me when/));
    fireEvent.click(screen.getByRole("button", { name: "Notify Me When It Launches" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email unavailable");
    expect(screen.queryByRole("status")).toBeNull();
  });
});
describe("Travel administration", () => {
  it("restricts statistics and exports to administrators", () => {
    view(<TravelAdmin />);
    expect(screen.queryByText("Export CSV")).toBeNull();
    expect(api.waitlistStats).not.toHaveBeenCalled();
  });
  it("renders real consent and preference counts", async () => {
    market.state = { isAdmin: true, user: member, ready: true };
    vi.mocked(api.waitlistStats).mockResolvedValue({
      total: 7,
      new: 3,
      active: 6,
      withdrawn: 1,
      days: { "2026-11-26": 3 },
      interests: { "Budget travel": 4 },
      destinations: { Coorg: 2 },
    });
    view(<TravelAdmin />);
    expect(await screen.findByText("Budget travel")).toBeVisible();
    expect(screen.getByText("Coorg")).toBeVisible();
    expect(screen.getByText("7")).toBeVisible();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeEnabled();
  });
  it("quotes CSV values safely, including withdrawn contacts", () => {
    const csv = travelCsv([
      {
        id: "id",
        email: "=value@example.invalid",
        consent: false,
        consent_version: "v1",
        created_at: "2026-11-01",
        withdrawn_at: "2026-11-02",
        consent_at: "2026-11-01",
        destinations: ["Goa", "Coorg"],
        interests: [],
      },
    ]);
    expect(csv).toContain('"\'=value@example.invalid"');
    expect(csv).toContain('"Withdrawn"');
    expect(csv).toContain('"Goa, Coorg"');
  });
});
