import { lazy, Suspense, useCallback, useMemo, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarDays,
  Check,
  ChevronRight,
  Home,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Link } from "../router";
import { Dialog } from "../components/ui/Dialog";
import type { Place } from "../landing/DiscoveryMap";
import type { RoomListing } from "./api";
import {
  approximateCoordinate,
  calculateRoomCosts,
  expenseLabels,
  expenseModes,
  expensePerPerson,
  formatPaise,
  isRoomSeeker,
  lifestyleLabels,
  oneTimeExpense,
  typeLabels,
  type RoomData,
} from "./model";
import "./room-discovery.css";

const StreetMap = lazy(() => import("../landing/StreetMap"));
export const areaName = (data: RoomData) =>
  [data.location.locality, data.location.city].filter(Boolean).join(", ");
export function roomDate(value: string) {
  if (!value) return "To be confirmed";
  const date = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(date.getTime())
    ? "To be confirmed"
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
export function roomPrice(data: RoomData) {
  return isRoomSeeker(data.basic.type)
    ? formatPaise(data.costs.maxBudgetPaise)
    : formatPaise(calculateRoomCosts(data.costs).rentPaise);
}
export function monthlyLabel(data: RoomData) {
  if (isRoomSeeker(data.basic.type))
    return data.costs.targetMonthlyPaise
      ? formatPaise(data.costs.targetMonthlyPaise) + " preferred monthly total"
      : "Monthly total open to discussion";
  return formatPaise(calculateRoomCosts(data.costs).monthlyPaise) + " estimated monthly total";
}

export function RoomMap({
  entries,
  city,
  onSelect,
}: {
  entries: { id: string; data: RoomData }[];
  city: string;
  onSelect?: (id: string) => void;
}) {
  const [selection, setSelection] = useState("");
  const clusters = useMemo(() => {
    const groups = new Map<string, { place: Place; entries: typeof entries }>();
    for (const item of entries) {
      const { lat, lng } = item.data.location;
      if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const name = areaName(item.data);
      const group = groups.get(name) || {
        place: {
          name,
          lat: approximateCoordinate(lat),
          lng: approximateCoordinate(lng),
          offers: 0,
          groups: 0,
          stores: new Set<string>(),
        },
        entries: [],
      };
      group.entries.push(item);
      groups.set(name, group);
    }
    return groups;
  }, [entries]);
  const places = useMemo(() => Array.from(clusters.values(), (v) => v.place), [clusters]);
  const select = useCallback((name: string) => setSelection(name), []);
  const selected = clusters.get(selection);
  if (!places.length)
    return (
      <div className="rs-callout">
        <MapPin size={20} />
        <span>
          Approximate map locations are unavailable for these listings. Use their locality names
          below.
        </span>
      </div>
    );
  return (
    <div className="rs-map">
      <Suspense fallback={<p role="status">Loading locality map…</p>}>
        <StreetMap city={city} places={places} select={select} />
      </Suspense>
      <div className="rs-map-caption">
        <MapPin size={15} /> Pins show approximate localities.
      </div>
      {onSelect && (
        <div className="rs-map-places">
          {places.map((p) => (
            <button
              type="button"
              key={p.name}
              aria-pressed={p.name === selection}
              onClick={() => select(p.name)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      {onSelect && selected && (
        <div className="rs-map-links">
          {selected.entries.map((r) => (
            <button type="button" key={r.id} onClick={() => onSelect(r.id)}>
              {r.data.basic.title}
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoomPhotoFallback({ seeker = false }: { seeker?: boolean }) {
  return (
    <div className="rs-photo-missing">
      <span>{seeker ? <UsersRound size={34} /> : <Home size={34} />}</span>
      <small>{seeker ? "Roommate requirement" : "No property photo"}</small>
    </div>
  );
}

function Gallery({ data }: { data: RoomData }) {
  const [index, setIndex] = useState<number | null>(null);
  const photos = data.photos;
  if (!photos.length)
    return (
      <div className="rs-gallery empty">
        <RoomPhotoFallback seeker={isRoomSeeker(data.basic.type)} />
      </div>
    );
  return (
    <>
      <div className={"rs-gallery count-" + Math.min(photos.length, 3)}>
        {photos.slice(0, 3).map((src, i) => (
          <button
            type="button"
            key={src}
            onClick={() => setIndex(i)}
            aria-label={"Open property photo " + (i + 1)}
          >
            <img
              src={src}
              alt={data.basic.title + " — photo " + (i + 1)}
              loading={i ? "lazy" : "eager"}
            />
            {(i === 2 || i === photos.length - 1) && (
              <span className="rs-gallery-count">
                <ImageIcon size={16} />
                {photos.length} {photos.length === 1 ? "photo" : "photos"}
              </span>
            )}
          </button>
        ))}
      </div>
      <Dialog
        open={index !== null}
        onOpenChange={(open) => {
          if (!open) setIndex(null);
        }}
        title="Property photos"
      >
        {index !== null && (
          <div className="rs-lightbox">
            <img src={photos[index]} alt={data.basic.title + " — photo " + (index + 1)} />
            <div>
              <button
                className="rs-icon"
                type="button"
                disabled={index === 0}
                aria-label="Previous photo"
                onClick={() => setIndex(index - 1)}
              >
                <ArrowLeft size={18} />
              </button>
              <span>
                {index + 1} of {photos.length}
              </span>
              <button
                className="rs-icon"
                type="button"
                disabled={index === photos.length - 1}
                aria-label="Next photo"
                onClick={() => setIndex(index + 1)}
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

function InfoRows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="rs-facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CostBreakdown({ data }: { data: RoomData }) {
  const c = data.costs;
  if (isRoomSeeker(data.basic.type))
    return (
      <section className="rs-detail-section">
        <h2>Accommodation budget</h2>
        <InfoRows
          rows={[
            [
              "Monthly rent budget",
              formatPaise(c.minBudgetPaise) + " – " + formatPaise(c.maxBudgetPaise),
            ],
            ["Maximum deposit", formatPaise(c.maxDepositPaise)],
            [
              "Preferred monthly total",
              c.targetMonthlyPaise ? formatPaise(c.targetMonthlyPaise) : "Open to discussion",
            ],
          ]}
        />
      </section>
    );
  const totals = calculateRoomCosts(c);
  return (
    <section className="rs-detail-section">
      <h2>Cost breakdown</h2>
      <p>
        {c.split === "equal"
          ? "Equal rent and deposit split"
          : "Custom rent and deposit contributions"}{" "}
        across {c.occupants} {c.occupants === 1 ? "occupant" : "occupants"}.
      </p>
      <InfoRows
        rows={[
          ["Total property rent / month", formatPaise(c.rentPaise)],
          ["Monthly rent per person", formatPaise(totals.rentPaise)],
          ["Total security deposit", formatPaise(c.depositPaise)],
          ["Refundable deposit per person", formatPaise(totals.depositPaise)],
        ]}
      />
      <div className="rs-expenses">
        <table>
          <caption>Additional expenses per person</caption>
          <thead>
            <tr>
              <th>Expense</th>
              <th>Arrangement</th>
              <th>Your share</th>
            </tr>
          </thead>
          <tbody>
            {c.expenses.map((e) => {
              const share = expensePerPerson(e, c.occupants);
              return (
                <tr key={e.key}>
                  <th scope="row">
                    {expenseLabels[e.key]}
                    {oneTimeExpense(e.key) && <small>One time</small>}
                  </th>
                  <td>
                    {expenseModes[e.mode]}
                    {e.mode === "shared" && (
                      <small>{formatPaise(e.amountPaise)} household total</small>
                    )}
                  </td>
                  <td>
                    {e.mode === "included"
                      ? "Included"
                      : e.mode === "na"
                        ? "—"
                        : e.mode === "usage" && !share
                          ? "At actuals"
                          : formatPaise(share)}
                    {(e.mode === "usage" || e.estimated) &&
                      e.mode !== "included" &&
                      e.mode !== "na" &&
                      share > 0 && <small>Estimated</small>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="rs-totals">
        <InfoRows
          rows={[
            ["Estimated monthly total per person", formatPaise(totals.monthlyPaise)],
            ["Non-refundable one-time charges", formatPaise(totals.oneTimePaise)],
            ["Estimated move-in cost per person", formatPaise(totals.moveInPaise)],
          ]}
        />
      </div>
      <small>
        Move-in cost includes the first month, refundable deposit and one-time charges. Usage-based
        bills may vary.
      </small>
    </section>
  );
}

export function RoomSafetyNote() {
  return (
    <aside className="rs-safety-note">
      <ShieldCheck size={26} />
      <div>
        <strong>Room Sharing Safety</strong>
        <p>Visit the property and verify the poster before paying any deposit.</p>
        <Link to="/rooms/safety">
          Read the roommate safety guide <ArrowRight size={14} />
        </Link>
      </div>
    </aside>
  );
}

export function RoomPresentation({
  data,
  listing,
  actions,
  interest,
}: {
  data: RoomData;
  listing?: RoomListing;
  actions?: ReactNode;
  interest?: ReactNode;
}) {
  const { basic: b, location: l, preferences: p } = data;
  const seeker = isRoomSeeker(b.type);
  const age =
    p.minAge && p.maxAge
      ? p.minAge + "–" + p.maxAge
      : p.minAge
        ? "At least " + p.minAge
        : p.maxAge
          ? "Up to " + p.maxAge
          : "";
  const prefs: [string, string, string][] = [
    ...(p.sharedAccommodation
      ? ([
          ["roommate", "Preferred roommate", p.roommate === "Any" ? "No preference" : p.roommate],
          ["age", "Preferred adult age", age],
        ] as [string, string, string][])
      : []),
    ["occupation", "Occupation", p.occupation === "Any" ? "No preference" : p.occupation],
    ...Object.entries(lifestyleLabels).map(
      ([k, label]) => [k, label, p[k as keyof typeof lifestyleLabels]] as [string, string, string],
    ),
  ];
  const mapEntries = useMemo(() => [{ id: listing?.id || "preview", data }], [data, listing?.id]);
  return (
    <article className="rs-presentation">
      <header className="rs-detail-heading">
        <span className="rs-type">{typeLabels[b.type]}</span>
        <h1>{b.title || "Your listing title"}</h1>
        <div className="rs-loc">
          <MapPin size={16} />
          {areaName(data)}
          {listing?.distance_km != null &&
            " · About " + listing.distance_km.toFixed(1) + " km away"}
        </div>
        {actions && <div className="rs-detail-actions">{actions}</div>}
      </header>
      <Gallery data={data} />
      <div className="rs-detail-layout">
        <div className="rs-detail-body">
          <section className="rs-detail-section">
            <h2>{seeker ? "About this requirement" : "About this home"}</h2>
            <div className="rs-home-stats">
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
                {b.roommatesRequired} roommate{b.roommatesRequired === 1 ? "" : "s"} wanted
              </span>
            </div>
            <p className="rs-preserve">{b.description}</p>
            <InfoRows
              rows={[
                ["Current occupants", String(b.currentOccupants)],
                ["Available places", String(b.vacancies)],
                [seeker ? "Intended move-in" : "Available from", roomDate(b.availableFrom)],
                ["Preferred stay", b.durationMonths + " months"],
              ]}
            />
          </section>
          {!!listing?.match_reasons?.length && listing.match_label && (
            <section className="rs-detail-section">
              <h2>{listing.match_label}</h2>
              <ul className="rs-checks">
                {listing.match_reasons.map((r) => (
                  <li key={r}>
                    <Check size={16} />
                    {r}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <CostBreakdown data={data} />
          <section className="rs-detail-section">
            <h2>Roommate Preferences</h2>
            <dl className="rs-facts">
              {prefs
                .filter(([, , v]) => !!v)
                .map(([key, label, v]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>
                      {v}{" "}
                      {v !== "No preference" && (
                        <small>{p.required.includes(key) ? "Required" : "Flexible"}</small>
                      )}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>
          <section className="rs-detail-section">
            <h2>{seeker ? "Preferred amenities" : "Amenities"}</h2>
            {data.amenities.length ? (
              <ul className="rs-checks">
                {data.amenities.map((a) => (
                  <li key={a}>
                    <Check size={16} />
                    {a}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No amenities specified.</p>
            )}
          </section>
          {b.houseRules && (
            <section className="rs-detail-section">
              <h2>House rules</h2>
              <p className="rs-preserve">{b.houseRules}</p>
            </section>
          )}
          <section className="rs-detail-section">
            <h2>Approximate location</h2>
            <p>
              <MapPin size={16} /> {[l.locality, l.city, l.state].filter(Boolean).join(", ")}
            </p>
            {l.metro && <p>Nearby metro · {l.metro}</p>}
            {l.workplace && <p>Nearby workplace or college · {l.workplace}</p>}
            {l.lat != null && l.lng != null && <RoomMap entries={mapEntries} city={l.city} />}
          </section>
          {listing && (
            <section className="rs-detail-section">
              <h2>Posted by</h2>
              <div className="rs-poster">
                <span>{(listing.owner_name || "M").slice(0, 1)}</span>
                <div>
                  <strong>{listing.owner_name || "Marketplace member"}</strong>
                  <small>
                    Posted {roomDate(listing.created_at)} · Updated {roomDate(listing.updated_at)}
                  </small>
                </div>
              </div>
            </section>
          )}
          <RoomSafetyNote />
        </div>
        <aside className="rs-detail-aside">
          <div className="rs-summary">
            <p>{seeker ? "Maximum rent budget" : "Monthly rent per person"}</p>
            <strong className="rs-large-price">
              {roomPrice(data)}
              <small>/ month</small>
            </strong>
            <span>{monthlyLabel(data)}</span>
            <hr />
            <p>
              <CalendarDays size={16} />
              {seeker ? "Move-in" : "Available"} · {roomDate(b.availableFrom)}
            </p>
            {!seeker && (
              <p>
                <Maximize2 size={16} />
                {formatPaise(calculateRoomCosts(data.costs).depositPaise)} refundable deposit
              </p>
            )}
            {interest}
          </div>
        </aside>
      </div>
      {interest && (
        <div className="rs-mobile-interest">
          <div>
            <small>{seeker ? "Max. rent budget" : "Rent per person"}</small>
            <strong>{roomPrice(data)} / mo</strong>
          </div>
          {interest}
        </div>
      )}
    </article>
  );
}
export function RoomPreview({ data }: { data: RoomData }) {
  return <RoomPresentation data={data} />;
}
