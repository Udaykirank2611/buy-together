import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BedDouble, MapPinned, Search, ShoppingBag, UsersRound } from "lucide-react";
import { useMarket } from "../data/store";
import { Link, useNavigate } from "../router";
import { roomSearch } from "../rooms/api";
import { roomQueryFromText, travelQuery } from "../rooms/search";
import { Dialog } from "./ui/Dialog";
import "./marketplace-dialogs.css";

export function PostChoice({ close }: { close: () => void }) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="Create a post"
    >
      <div className="bt-market-choices">
        {[
          {
            icon: ShoppingBag,
            title: "Split an offer",
            text: "Find someone to share a promotion.",
            to: "/dashboard/offers/new",
          },
          {
            icon: UsersRound,
            title: "Start a buying group",
            text: "Bring together buyers looking for the same product.",
            to: "/dashboard/groups/new",
          },
          {
            icon: BedDouble,
            title: "Room Sharing",
            text: "Offer a room or post a roommate requirement.",
            to: "/rooms/new",
          },
          {
            icon: MapPinned,
            title: "Travel & Tourism",
            text: "Coming Soon · Get early access",
            to: "/travel",
          },
        ].map(({ icon: Icon, title, text, to }) => (
          <Link key={to} to={to} onClick={close}>
            <Icon />
            <span>
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
            <ArrowRight size={16} />
          </Link>
        ))}
      </div>
    </Dialog>
  );
}
export function MarketplaceSearch({
  initial = "",
  close,
}: {
  initial?: string;
  close: () => void;
}) {
  const [input, setInput] = useState(initial),
    [query, setQuery] = useState(initial.trim());
  const { offers, groups, user } = useMarket();
  const navigate = useNavigate();
  const filters = roomQueryFromText(query),
    travel = travelQuery(query);
  const rooms = useQuery({
    queryKey: ["rooms", "global-search", user?.id, filters],
    queryFn: () => roomSearch(filters, 0, 4),
    enabled: !!query && !travel,
    staleTime: 30000,
    retry: 1,
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (travelQuery(input)) {
      close();
      navigate("/travel");
      return;
    }
    setQuery(input.trim());
  }
  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shopping = (items: typeof offers | typeof groups) =>
    items
      .filter((x) => {
        const text = [x.title, x.category, x.area, x.city, x.brand].join(" ").toLocaleLowerCase();
        return !["Closed", "Cancelled"].includes(x.status) && terms.every((t) => text.includes(t));
      })
      .slice(0, 4);
  const allRooms = new URLSearchParams(
    Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, String(v)])),
  );
  const groupsToRender = [
    {
      label: "Split offers",
      to: "/dashboard/offers?q=" + encodeURIComponent(query),
      rows: shopping(offers).map((x) => ({
        title: x.title,
        to: "/dashboard/offers/" + x.id,
        area: [x.area, x.city].filter(Boolean).join(", "),
      })),
    },
    {
      label: "Buying groups",
      to: "/dashboard/groups?q=" + encodeURIComponent(query),
      rows: shopping(groups).map((x) => ({
        title: x.title,
        to: "/dashboard/groups/" + x.id,
        area: [x.area, x.city].filter(Boolean).join(", "),
      })),
    },
    ...(!travel
      ? [
          {
            label: "Room Sharing",
            to: "/rooms" + (allRooms.size ? "?" + allRooms : ""),
            rows: (rooms.data || []).map((x) => ({
              title: x.data.basic.title,
              to: "/rooms/" + x.id,
              area: [x.data.location.locality, x.data.location.city].filter(Boolean).join(", "),
            })),
          },
        ]
      : []),
  ];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="Search Dealationship"
    >
      <form className="bt-market-search-form" onSubmit={submit}>
        <input
          type="search"
          aria-label="Marketplace search query"
          placeholder="Try a room near JNTU or a car model"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={160}
          required
        />
        <button className="bt-btn" aria-label="Search marketplace" type="submit">
          <Search size={17} />
        </button>
      </form>
      {!!query && (
        <div className="bt-market-search-results" aria-live="polite">
          {travel && (
            <section>
              <h3>Travel &amp; Tourism · Coming Soon</h3>
              <Link to="/travel" onClick={close}>
                Explore upcoming travel features and get early access <ArrowRight size={15} />
              </Link>
            </section>
          )}
          {groupsToRender.map((g) => (
            <section key={g.label}>
              <div>
                <h3>{g.label}</h3>
                <Link to={g.to} onClick={close}>
                  View all <ArrowRight size={13} />
                </Link>
              </div>
              {g.rows.length ? (
                <ul>
                  {g.rows.map((r) => (
                    <li key={r.to}>
                      <Link to={r.to} onClick={close}>
                        <strong>{r.title}</strong>
                        <small>{r.area}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : g.label === "Room Sharing" && rooms.isPending ? (
                <p>Searching rooms…</p>
              ) : g.label === "Room Sharing" && rooms.isError ? (
                <button onClick={() => void rooms.refetch()}>Retry room search</button>
              ) : (
                <p>No matches.</p>
              )}
            </section>
          ))}
        </div>
      )}
    </Dialog>
  );
}
