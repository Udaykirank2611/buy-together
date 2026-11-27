import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Compass,
  DoorOpen,
  HeartHandshake,
  Home,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UsersRound,
} from "lucide-react";
import Brand from "../components/Brand";
import { Dialog } from "../components/ui/Dialog";
import { useMarket } from "../data/core";
import { Link, useNavigate, useSearchParams } from "../router";
import {
  roomAction,
  roomCatalog,
  roomGet,
  roomSearch,
  type RoomFilters,
  type RoomListing,
} from "./api";
import {
  getRoomLocation,
  parseRoomFilters,
  RoomFilterDialog,
  serializeRoomFilters,
} from "./RoomFilters";
import {
  areaName,
  monthlyLabel,
  RoomMap,
  RoomPhotoFallback,
  RoomPresentation,
  roomDate,
  roomPrice,
  RoomSafetyNote,
} from "./RoomPresentation";
import { useRoomActions } from "./RoomActions";
import { isRoomSeeker, typeLabels } from "./model";
import { roomQueryFromText } from "./search";
import "./room-discovery.css";

export { RoomPreview } from "./RoomPresentation";

const categories = [
  { key: "have_room", label: "Available Rooms", icon: BedDouble },
  { key: "need_room", label: "Find a Roommate", icon: UsersRound },
  { key: "rent_together", label: "Rent a Flat Together", icon: Building2 },
  { key: "replacement", label: "Roommate Replacement", icon: DoorOpen },
] as const;
const sorts = {
  recent: "Recently posted",
  nearest: "Nearest first",
  rent: "Lowest rent first",
  monthly: "Lowest total monthly cost",
  available: "Earliest availability",
  match: "Best preference match",
};
const PAGE_SIZE = 12;
type Actions = ReturnType<typeof useRoomActions>;
export function RoomHeader() {
  const { user } = useMarket();
  const [menuOpen, setMenuOpen] = useState(false);
  const links = [
    ["/", "Home"],
    ["/#deals", "Offers"],
    ["/#group-buying", "Buying groups"],
    ["/rooms", "Room Sharing"],
    ["/travel", "Travel & Tourism"],
    ["/dashboard/messages", "Messages"],
  ].map(([to, title]) => (
    <Link key={to} to={to} className={to === "/rooms" ? "current" : undefined} onClick={() => setMenuOpen(false)}>
      {title} {to === "/travel" && <small>Coming Soon</small>}
    </Link>
  ));
  return (
    <header className="rs-header">
      <div className="rs-wrap rs-header-inner">
        <Link to="/" aria-label="BuyTogether home">
          <Brand />
        </Link>
        <nav aria-label="Marketplace navigation">{links}</nav>
        <Link
          className="rs-button outline"
          to={user ? "/dashboard/rooms" : "/login?next=%2Fdashboard%2Frooms"}
        >
          {user ? "My dashboard" : "Sign in"}
        </Link>
        <button type="button" className="rs-menu-button" onClick={() => setMenuOpen(true)} aria-label="Open marketplace navigation"><Menu size={22}/></button>
      </div>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen} title="BuyTogether" drawer>
        <nav aria-label="Mobile marketplace navigation" className="rs-drawer-links">{links}<Link to="/dashboard" onClick={() => setMenuOpen(false)}>Dashboard</Link></nav>
      </Dialog>
    </header>
  );
}
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="rs-page">
      <RoomHeader />
      {children}
      <footer className="rs-footer">
        <div className="rs-wrap">
          <Link to="/">
            <Brand />
          </Link>
          <nav aria-label="Room Sharing footer">
            <Link to="/rooms">Explore rooms</Link>
            <Link to="/rooms/new">Post a requirement</Link>
            <Link to="/dashboard/rooms">My room listings</Link>
            <Link to="/rooms/safety">Roommate safety guide</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
function RoomCard({ room, actions }: { room: RoomListing; actions: Actions }) {
  const d = room.data,
    b = d.basic,
    seeker = isRoomSeeker(b.type);
  return (
    <article className="rs-card">
      <div className="rs-card-cover">
        <Link to={"/rooms/" + room.id} aria-label={"View " + b.title}>
          {d.photos[0] ? (
            <img src={d.photos[0]} alt={b.title} loading="lazy" />
          ) : (
            <RoomPhotoFallback seeker={seeker} />
          )}
        </Link>
        <span className="rs-type">{typeLabels[b.type]}</span>
        {actions.saveButton(room, true)}
      </div>
      <div className="rs-card-main">
        <div className="rs-loc">
          <MapPin size={14} />
          {areaName(d)}
          {room.distance_km != null && " · ~" + room.distance_km.toFixed(1) + " km"}
        </div>
        <h3>
          <Link to={"/rooms/" + room.id}>{b.title}</Link>
        </h3>
        <p className="rs-card-price">
          <strong>{roomPrice(d)}</strong>
          <span>{seeker ? "max. rent budget / mo" : "rent / person / mo"}</span>
        </p>
        <p className="rs-monthly">{monthlyLabel(d)}</p>
        <div className="rs-card-specs">
          <span>
            <Home />
            {b.bhk} {b.propertyType}
          </span>
          <span>
            <BedDouble />
            {b.roomType} room
          </span>
          <span>
            <UsersRound />
            {d.preferences.sharedAccommodation && d.preferences.roommate !== "Any"
              ? d.preferences.roommate + " preferred"
              : "Any roommate"}
          </span>
          <span>
            <DoorOpen />
            {seeker
              ? b.roommatesRequired + " wanted"
              : b.vacancies + " " + (b.vacancies === 1 ? "vacancy" : "vacancies")}
          </span>
        </div>
        <div className="rs-loc">
          <CalendarDays size={14} />
          {seeker ? "Move-in" : "Available"} · {roomDate(b.availableFrom)}
        </div>
        {!!d.amenities.length && (
          <div className="rs-tags">
            {d.amenities.slice(0, 3).map((a) => (
              <span key={a}>{a}</span>
            ))}
            {d.amenities.length > 3 && <small>+{d.amenities.length - 3}</small>}
          </div>
        )}
        {!!room.match_reasons?.length && room.match_label && (
          <div className="rs-match">
            <HeartHandshake size={15} />
            <span>
              <b>{room.match_label}</b> · {room.match_reasons.join(" · ")}
            </span>
          </div>
        )}
        <small className="rs-posted">Posted {roomDate(room.created_at)}</small>
        <div className="rs-card-actions">
          <Link className="rs-button outline" to={"/rooms/" + room.id}>
            View Details
          </Link>
          {actions.interestButton(room)}
        </div>
      </div>
    </article>
  );
}
function StateBox({
  title,
  children,
  icon = "home",
}: {
  title: string;
  children?: ReactNode;
  icon?: "home" | "error" | "search";
}) {
  return (
    <div className="rs-empty">
      <span>
        {icon === "search" ? (
          <Search size={25} />
        ) : icon === "error" ? (
          <RefreshCw size={25} />
        ) : (
          <Home size={25} />
        )}
      </span>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
function LoadError({ retry }: { retry: () => void }) {
  return (
    <StateBox title="Couldn’t load rooms" icon="error">
      <p>Check your connection and try again.</p>
      <button type="button" className="rs-button outline" onClick={retry}>
        Try again
      </button>
    </StateBox>
  );
}
function LoadingRooms() {
  return (
    <div className="rs-loading" role="status">
      <span />
      Loading listings…
    </div>
  );
}

export function RoomExplore() {
  const [params, setParams] = useSearchParams();
  const f = useMemo(() => parseRoomFilters(params), [params]);
  const serverFilters = useMemo(() => {
    const { q, ...selected } = f;
    return { ...roomQueryFromText(q || ""), ...selected };
  }, [f]);
  const parsedPage = Number(params.get("page") || 0),
    page = Number.isInteger(parsedPage) && parsedPage >= 0 ? Math.min(parsedPage, 10000) : 0;
  const map = params.get("view") === "map";
  const [text, setText] = useState(f.q || ""),
    [filterDialog, setFilterDialog] = useState<{ draft: RoomFilters; notice?: string } | null>(
      null,
    ),
    [locating, setLocating] = useState(false);
  const { user } = useMarket(),
    actions = useRoomActions(),
    navigate = useNavigate();
  const resultRef = useRef<HTMLElement>(null);
  useEffect(() => setText(f.q || ""), [f.q]);
  const search = useQuery({
    queryKey: ["rooms", "search", user?.id, serverFilters, page],
    queryFn: () => roomSearch(serverFilters, page, PAGE_SIZE),
    retry: 1,
  });
  const catalog = useQuery({
    queryKey: ["rooms", "catalog"],
    queryFn: roomCatalog,
    staleTime: 60000,
    retry: 1,
  });
  const results = search.data || [];
  const next = useQuery({
    queryKey: ["rooms", "search", user?.id, serverFilters, page + 1],
    queryFn: () => roomSearch(serverFilters, page + 1, PAGE_SIZE),
    enabled: results.length === PAGE_SIZE,
    retry: 1,
  });
  function change(filters: RoomFilters, nextPage = 0, mapView = map) {
    const p = serializeRoomFilters(filters);
    if (nextPage) p.set("page", String(nextPage));
    if (mapView) p.set("view", "map");
    setParams(p);
  }
  function focusResults() {
    resultRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  }
  async function chooseSort(sort: string) {
    if (sort === "nearest" && f.lat == null) {
      setLocating(true);
      try {
        const loc = await getRoomLocation();
        change({ ...f, city: undefined, locality: undefined, ...loc, sort });
      } catch (e) {
        setFilterDialog({ draft: { ...f, sort }, notice: (e as Error).message });
      } finally {
        setLocating(false);
      }
    } else change({ ...f, sort });
  }
  function enterSearch(e: FormEvent) {
    e.preventDefault();
    change({ ...f, q: text.trim() });
    focusResults();
  }
  const advancedCount = Object.entries(f).filter(
    ([k, v]) => !["q", "type", "sort", "lat", "lng"].includes(k) && v != null && v !== "",
  ).length;
  const activeSort = f.sort || "recent";
  return (
    <Frame>
      <main>
        <section className="rs-hero">
          <div className="rs-wrap rs-hero-inner">
            <div className="rs-hero-copy">
              <p className="rs-eyebrow">
                <Home size={16} /> Room Sharing
              </p>
              <h1>
                Find the Right Room.
                <br />
                <em>Find the Right People.</em>
              </h1>
              <p>
                Discover compatible roommates, share living expenses and find a place that feels
                like home.
              </p>
              <div className="rs-hero-actions">
                <button type="button" className="rs-button primary" onClick={focusResults}>
                  Explore Rooms <ArrowRight size={17} />
                </button>
                <Link to="/rooms/new" className="rs-button outline">
                  <Plus size={17} />
                  Post a Requirement
                </Link>
              </div>
            </div>
            <div className="rs-hero-photo">
              <img
                src="/images/room-sharing-interior.webp"
                alt="Sunlit living room with a sofa and shared seating"
                fetchPriority="high"
                width={1200}
                height={800}
              />
            </div>
          </div>
        </section>
        <div className="rs-wrap">
          <nav className="rs-categories" aria-label="Listing categories">
            {categories.map((c) => (
              <button
                className={f.type === c.key ? "selected" : ""}
                key={c.key}
                type="button"
                aria-pressed={f.type === c.key}
                onClick={() => {
                  change({ ...f, type: f.type === c.key ? undefined : c.key });
                  focusResults();
                }}
              >
                <span>
                  <c.icon size={22} />
                </span>
                {c.label}
                <ChevronRight size={15} />
              </button>
            ))}
          </nav>
          <section ref={resultRef} className="rs-results" id="room-results">
            <div className="rs-section-heading">
              <div>
                <h2>Explore rooms &amp; roommates</h2>
                {(f.locality || f.city) && (
                  <p>
                    <MapPin size={15} />
                    {[f.locality, f.city].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
              <div className="rs-view-switch" aria-label="Results view">
                <button type="button" aria-pressed={!map} onClick={() => change(f, page, false)}>
                  <List size={16} />
                  List
                </button>
                <button type="button" aria-pressed={map} onClick={() => change(f, page, true)}>
                  <MapIcon size={16} />
                  Map
                </button>
              </div>
            </div>
            <div className="rs-search-controls">
              <form className="rs-search" onSubmit={enterSearch}>
                <Search size={20} />
                <input
                  type="search"
                  aria-label="Search rooms by location or keyword"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Search a city, locality, workplace or keyword"
                />
                <button type="submit" className="rs-button primary">
                  Search
                </button>
              </form>
              <button
                type="button"
                className="rs-button outline"
                onClick={() => setFilterDialog({ draft: f })}
              >
                <SlidersHorizontal size={17} />
                Filters{advancedCount ? " (" + advancedCount + ")" : ""}
              </button>
            </div>
            <div className="rs-sort-row">
              <div className="rs-pills" aria-label="Discovery collections">
                {[
                  { key: "recent", label: "Recently posted" },
                  { key: "monthly", label: "Affordable" },
                  { key: "nearest", label: "Nearby" },
                  { key: "match", label: "Recommended" },
                ].map((x) => (
                  <button
                    type="button"
                    key={x.key}
                    disabled={locating}
                    aria-pressed={activeSort === x.key}
                    onClick={() => void chooseSort(x.key)}
                  >
                    {x.key === "nearest" && <LocateFixed size={14} />} {x.label}
                  </button>
                ))}
              </div>
              <select
                aria-label="Sort room listings"
                value={activeSort}
                onChange={(e) => void chooseSort(e.target.value)}
              >
                {Object.entries(sorts).map(([s, label]) => (
                  <option key={s} value={s}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {activeSort === "match" && (
              <p className="rs-hint">
                {user ? (
                  <Link to="/dashboard/rooms">
                    Update your roommate preferences for personalized matches.
                  </Link>
                ) : (
                  <Link to="/login?next=%2Fdashboard%2Frooms">
                    Sign in and set preferences for personalized matches.
                  </Link>
                )}
              </p>
            )}
            {locating && <p role="status">Finding your approximate location…</p>}
            {!!(f.q || f.type || advancedCount) && (
              <div className="rs-filter-summary">
                <span>
                  {[
                    f.q && "“" + f.q + "”",
                    f.type && typeLabels[f.type as keyof typeof typeLabels],
                    f.city,
                    f.locality,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Filtered listings"}
                </span>
                <button type="button" onClick={() => change({})}>
                  Clear search &amp; filters
                </button>
              </div>
            )}
            {search.isPending ? (
              <LoadingRooms />
            ) : search.isError ? (
              <LoadError retry={() => void search.refetch()} />
            ) : results.length ? (
              <>
                {map && (
                  <RoomMap
                    entries={results}
                    city={f.city || results[0].data.location.city}
                    onSelect={(id) => navigate("/rooms/" + id)}
                  />
                )}
                <div className="rs-grid">
                  {results.map((r) => (
                    <RoomCard key={r.id} room={r} actions={actions} />
                  ))}
                </div>
              </>
            ) : (
              <StateBox
                title={
                  f.q || f.type || advancedCount
                    ? "No matching listings"
                    : "No room listings here yet"
                }
                icon="search"
              >
                <p>
                  {f.q || f.type || advancedCount
                    ? "Try another neighbourhood or broaden your filters."
                    : "Start by posting a room or telling potential roommates what you’re looking for."}
                </p>
                <Link className="rs-button outline" to="/rooms/new">
                  <Plus size={15} />
                  Post a Requirement
                </Link>
              </StateBox>
            )}
            {(page > 0 || results.length === PAGE_SIZE) && (
              <nav className="rs-pagination" aria-label="Room listing pages">
                <button
                  className="rs-button outline"
                  disabled={!page}
                  onClick={() => {
                    change(f, page - 1);
                    focusResults();
                  }}
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <span>Page {page + 1}</span>
                <button
                  className="rs-button outline"
                  disabled={results.length !== PAGE_SIZE || (!next.isError && !next.data?.length)}
                  onClick={() => {
                    change(f, page + 1);
                    focusResults();
                  }}
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </nav>
            )}
          </section>
          <RoomSafetyNote />
        </div>
      </main>
      {filterDialog && (
        <RoomFilterDialog
          initial={filterDialog.draft}
          initialNotice={filterDialog.notice}
          properties={catalog.data?.categories}
          amenities={catalog.data?.amenities}
          apply={(values) => {
            change(values);
            setFilterDialog(null);
          }}
          close={() => setFilterDialog(null)}
        />
      )}
      {actions.dialogs}
    </Frame>
  );
}

export function RoomDetails({ id }: { id: string }) {
  const { user } = useMarket(),
    actions = useRoomActions(),
    [params, setParams] = useSearchParams();
  const room = useQuery({
    queryKey: ["rooms", "detail", user?.id, id],
    queryFn: () => roomGet(id),
    retry: 1,
  });
  const listing = room.data;
  const similar = useQuery({
    queryKey: ["rooms", "similar", user?.id, id, listing?.data.location.city],
    enabled: !!listing,
    queryFn: () =>
      roomSearch(
        {
          city: listing!.data.location.city,
          excludeId: id,
          type: listing!.data.basic.type,
          sort: "match",
        },
        0,
        3,
      ),
    retry: 1,
  });
  const viewed = useRef(""),
    resume = useRef("");
  useEffect(() => {
    if (!listing || !user || user.id === listing.owner_id) return;
    const key = user.id + id;
    if (viewed.current === key) return;
    viewed.current = key;
    void roomAction("view", { id }).catch(() => {
      viewed.current = "";
    });
  }, [id, user, listing]);
  const action = params.get("action");
  useEffect(() => {
    if (!user || !listing || !action || resume.current === id + action) return;
    resume.current = id + action;
    if (
      action === "interest" &&
      listing.owner_id !== user.id &&
      !["pending", "accepted"].includes(listing.interest_status || "") &&
      listing.status === "published"
    )
      actions.open("interest", listing);
    if (action === "report" && listing.owner_id !== user.id) actions.open("report", listing);
    if (action === "save")
      document.querySelector<HTMLButtonElement>(".rs-detail-actions button")?.focus();
    const remaining = new URLSearchParams(params);
    remaining.delete("action");
    setParams(remaining, { replace: true });
  }, [user, listing, action, actions, id, params, setParams]);
  return (
    <Frame>
      <main className="rs-wrap rs-detail-main">
        <Link className="rs-back" to="/rooms">
          <ArrowLeft size={16} />
          Explore rooms
        </Link>
        {room.isPending ? (
          <LoadingRooms />
        ) : room.isError ? (
          <LoadError retry={() => void room.refetch()} />
        ) : !listing ? (
          <StateBox title="This listing is unavailable">
            <p>It may have been paused, filled or removed.</p>
            <Link to="/rooms" className="rs-button outline">
              Browse current listings
            </Link>
          </StateBox>
        ) : (
          <>
            <RoomPresentation
              key={listing.id}
              data={listing.data}
              listing={listing}
              actions={actions.detailButtons(listing)}
              interest={actions.interestButton(listing)}
            />
            <section className="rs-related">
              <div className="rs-section-heading">
                <h2>Similar listings</h2>
                <Link to={"/rooms?city=" + encodeURIComponent(listing.data.location.city)}>
                  Explore this city <ArrowRight size={16} />
                </Link>
              </div>
              {similar.isPending ? (
                <LoadingRooms />
              ) : similar.isError ? (
                <LoadError retry={() => void similar.refetch()} />
              ) : similar.data?.length ? (
                <div className="rs-grid">
                  {similar.data.map((r) => (
                    <RoomCard key={r.id} room={r} actions={actions} />
                  ))}
                </div>
              ) : (
                <p>No similar listings in {listing.data.location.city} yet.</p>
              )}
            </section>
          </>
        )}
      </main>
      {actions.dialogs}
    </Frame>
  );
}
export function RoomRecommendations({ city }: { city?: string }) {
  const { user } = useMarket(),
    actions = useRoomActions();
  const rows = useQuery({
    queryKey: ["rooms", "recommendations", user?.id, city],
    queryFn: () => roomSearch({ city, sort: user ? "match" : "recent" }, 0, 3),
    retry: 1,
  });
  return (
    <section className="rs-recommendations">
      <div className="rs-section-heading">
        <h2>
          {user ? "Recommended rooms" : "Recently posted rooms"}
          {city ? " in " + city : ""}
        </h2>
        <Link to={"/rooms" + (city ? "?city=" + encodeURIComponent(city) : "")}>
          Explore rooms <ArrowRight size={16} />
        </Link>
      </div>
      {rows.isPending ? (
        <LoadingRooms />
      ) : rows.isError ? (
        <LoadError retry={() => void rows.refetch()} />
      ) : rows.data?.length ? (
        <div className="rs-grid">
          {rows.data.map((r) => (
            <RoomCard key={r.id} room={r} actions={actions} />
          ))}
        </div>
      ) : (
        <p>
          No room listings{city ? " in " + city : ""} yet.{" "}
          <Link to="/rooms/new">Post a requirement.</Link>
        </p>
      )}
      {actions.dialogs}
    </section>
  );
}
const safetyTips = [
  [
    Home,
    "Visit the property",
    "Tour the property in person. Check the room, shared areas, amenities and access before paying.",
  ],
  [
    ShieldCheck,
    "Verify who can offer the room",
    "Ask to see proof of ownership or the tenant’s permission to find a roommate.",
  ],
  [
    DoorOpen,
    "Protect your deposit",
    "Avoid advance payments to unknown people. Independently verify payment details and request a receipt.",
  ],
  [
    UsersRound,
    "Meet potential roommates safely",
    "Meet in a public place first, tell someone you trust where you are going and keep early conversations in the app.",
  ],
  [
    CalendarDays,
    "Review the rental agreement",
    "Read the term, notice period, deposit return conditions and house rules before agreeing to move in.",
  ],
  [
    BedDouble,
    "Confirm all expenses",
    "Agree on each person’s rent, refundable deposit, utility split and one-time charges in writing.",
  ],
  [
    Compass,
    "Report suspicious activity",
    "Use Report on the listing to alert moderators about fake photos, misleading prices, harassment or suspicious payment requests.",
  ],
] as const;
export function RoomSafety() {
  return (
    <Frame>
      <main className="rs-wrap rs-guide">
        <Link className="rs-back" to="/rooms">
          <ArrowLeft size={16} />
          Room Sharing
        </Link>
        <p className="rs-eyebrow">
          <ShieldCheck size={16} />
          Room Sharing Safety
        </p>
        <h1>Meet safely. Move in with confidence.</h1>
        <p>
          Use this roommate safety guide when you arrange a visit, compare expenses or agree on a
          place.
        </p>
        <div className="rs-guide-grid">
          {safetyTips.map(([Icon, title, copy], i) => (
            <section id={i === safetyTips.length - 1 ? "report-a-listing" : undefined} key={title}>
              <Icon size={22} />
              <h2>{title}</h2>
              <p>{copy}</p>
              {i === safetyTips.length - 1 && (
                <Link to="/rooms">
                  Find the listing to report <ArrowRight size={14} />
                </Link>
              )}
            </section>
          ))}
        </div>
      </main>
    </Frame>
  );
}
