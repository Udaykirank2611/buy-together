import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "../router";
import { useMarket } from "../data/store";
import { roomAdmin, roomModerate, type RoomAdminData, type RoomListing } from "./api";
import { formatPaise, typeLabels } from "./model";
import "../travel/travel.css";

const countNames: Record<string, string> = {
  total: "Total room listings",
  active: "Active listings",
  pending: "Pending review",
  filled: "Filled listings",
  expired: "Expired listings",
  reported: "Reported listings",
  interests: "Interest requests",
  accepted: "Accepted connections",
};
const actions: Record<string, string> = {
  approve: "Approve",
  corrections: "Request corrections",
  reject: "Reject listing",
  remove: "Remove listing",
  suspend: "Suspend poster",
};
function errorText(err: unknown) {
  return err instanceof Error
    ? err.message
    : "The action could not be completed. Please try again.";
}
type Moderate = (action: string, payload: Record<string, unknown>) => Promise<void>;

function ListingReview({
  listing,
  moderate,
  busy,
}: {
  listing: RoomListing;
  moderate: Moderate;
  busy: boolean;
}) {
  const [action, setAction] = useState("");
  const [note, setNote] = useState("");
  const b = listing.data.basic,
    area = listing.data.location;
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await moderate(action, {
        id: action === "suspend" ? listing.owner_id : listing.id,
        note: note.trim(),
      });
      setAction("");
      setNote("");
    } catch {
      /* The panel shows the server error and keeps the draft note. */
    }
  }
  return (
    <article>
      <strong>{b.title || "Untitled draft"}</strong>
      <p>
        {[typeLabels[b.type], area.locality, area.city, listing.owner_name]
          .filter(Boolean)
          .join(" · ")}{" "}
        · {listing.status.replaceAll("_", " ")}
      </p>
      <details>
        <summary>Review listing</summary>
        <p>{b.description}</p>
        <p>{[b.propertyType, b.roomType, b.bhk].filter(Boolean).join(" · ")}</p>
        {listing.review_note && <p>Previous review · {listing.review_note}</p>}
        <Link to={"/rooms/" + listing.id} className="tv-text">
          Open full listing
        </Link>
        <form onSubmit={submit}>
          <label>
            Moderation action
            <select value={action} onChange={(e) => setAction(e.target.value)} required>
              <option value="">Select an action</option>
              {Object.entries(actions)
                .filter(
                  ([a]) =>
                    !["approve", "reject", "corrections"].includes(a) ||
                    listing.status === "pending_review",
                )
                .map(([v, label]) => (
                  <option value={v} key={v}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          {action && (
            <>
              <label>
                Reason {action === "approve" ? "(optional)" : ""}
                <textarea
                  value={note}
                  required={action !== "approve"}
                  maxLength={600}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <button disabled={busy || (action !== "approve" && !note.trim())} type="submit">
                Confirm · {actions[action]}
              </button>
            </>
          )}
        </form>
      </details>
    </article>
  );
}

function Settings({
  initial,
  moderate,
  busy,
}: {
  initial: RoomAdminData["settings"];
  moderate: Moderate;
  busy: boolean;
}) {
  const [days, setDays] = useState(String(initial.expiryDays));
  const [categories, setCategories] = useState(initial.categories.join("\n"));
  const [amenities, setAmenities] = useState(initial.amenities.join("\n"));
  const lines = (text: string) => [
    ...new Set(
      text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const valid = (text: string) => {
    const items = lines(text);
    return items.length > 0 && items.length <= 100 && items.every((item) => item.length <= 80);
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    void moderate("settings", {
      expiryDays: Number(days),
      categories: lines(categories),
      amenities: lines(amenities),
    }).catch(() => {});
  }
  return (
    <section className="tv-admin-panel">
      <h2>Listing settings</h2>
      <form onSubmit={submit}>
        <label>
          Listing expiration (days)
          <input
            type="number"
            min={7}
            max={365}
            required
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </label>
        <label>
          Accommodation categories (one per line)
          <textarea
            required
            maxLength={2500}
            value={categories}
            onChange={(e) => setCategories(e.target.value)}
          />
        </label>
        <label>
          Amenities (one per line)
          <textarea
            required
            maxLength={5000}
            value={amenities}
            onChange={(e) => setAmenities(e.target.value)}
          />
        </label>
        {(!valid(categories) || !valid(amenities)) && (
          <p role="status">Enter 1 to 100 items in each list, up to 80 characters per item.</p>
        )}
        <button disabled={busy || !valid(categories) || !valid(amenities)} type="submit">
          Save settings
        </button>
      </form>
    </section>
  );
}

export function RoomAdmin() {
  const { isAdmin, user } = useMarket();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["room-admin", user?.id, page],
    queryFn: () => roomAdmin(page),
    enabled: isAdmin,
    retry: 1,
  });
  async function moderate(action: string, payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await roomModerate(action, payload);
      await cache.invalidateQueries({ queryKey: ["room-admin", user?.id] });
      setMessage("Changes saved.");
    } catch (err) {
      setError(errorText(err));
      throw err;
    } finally {
      setBusy(false);
    }
  }
  const data = query.data;
  if (!isAdmin) return <p>Administrator access required.</p>;
  return (
    <section className="tv-admin">
      <h1>Room Sharing</h1>
      {query.isPending && <p role="status">Loading room management…</p>}
      {query.isError && (
        <p role="alert">
          {errorText(query.error)}{" "}
          <button className="tv-text" onClick={() => query.refetch()}>
            Try again
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="tv-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="tv-notice">
          {message}
        </p>
      )}
      {data && (
        <>
          <div className="tv-metrics">
            {Object.entries(countNames).map(([key, title]) => (
              <div key={key}>
                <strong>{Number(data.counts[key] ?? 0).toLocaleString("en-IN")}</strong>
                <span>{title}</span>
              </div>
            ))}
          </div>
          <div className="tv-breakdowns">
            {[
              { name: "Listings by city", entries: data.cities },
              {
                name: "Listings by category",
                entries: Object.fromEntries(
                  Object.entries(data.categories).map(([type, count]) => [
                    typeLabels[type as keyof typeof typeLabels] || type,
                    count,
                  ]),
                ),
              },
              { name: "Average advertised rent by locality", entries: data.rents, price: true },
            ].map(({ name, entries, price }) => (
              <section key={name}>
                <h2>{name}</h2>
                {Object.keys(entries).length ? (
                  <ul>
                    {Object.entries(entries)
                      .sort((a, b) => b[1] - a[1])
                      .map(([label, count]) => (
                        <li key={label}>
                          <span>{label}</span>
                          <strong>{price ? formatPaise(count) : count}</strong>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p>No data yet.</p>
                )}
              </section>
            ))}
          </div>
          <section className="tv-admin-panel">
            <h2>Listings</h2>
            {data.listings.length ? (
              data.listings.map((l) => (
                <ListingReview key={l.id} listing={l} moderate={moderate} busy={busy} />
              ))
            ) : (
              <p>No listings on this page.</p>
            )}
            <div className="tv-actions">
              <button disabled={!page || busy} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <span>Page {page + 1}</span>
              <button
                disabled={busy || (page + 1) * 25 >= data.counts.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </section>
          <section className="tv-admin-panel">
            <h2>User reports</h2>
            {!data.reports.length && <p>No reports on this page.</p>}
            {data.reports.map((r) => (
              <article key={r.id}>
                <strong>{r.reason}</strong>
                <p>
                  {r.status} ·{" "}
                  <Link className="tv-text" to={"/rooms/" + r.targetId}>
                    Review reported listing
                  </Link>
                </p>
                {r.status === "pending" && (
                  <div className="tv-actions">
                    {["resolved", "dismissed"].map((s) => (
                      <button
                        key={s}
                        disabled={busy}
                        onClick={() =>
                          void moderate("report", { id: r.id, status: s }).catch(() => {})
                        }
                      >
                        {s === "resolved" ? "Resolve report" : "Dismiss report"}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </section>
          <Settings
            key={JSON.stringify(data.settings)}
            initial={data.settings}
            moderate={moderate}
            busy={busy}
          />
          <section className="tv-admin-panel">
            <h2>Moderation audit log</h2>
            {!data.audit.length && <p>No moderation activity on this page.</p>}
            {data.audit.map((a) => (
              <article key={a.id}>
                <strong>{a.action.replaceAll("_", " ")}</strong> ·{" "}
                <time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString("en-IN")}</time>
              </article>
            ))}
          </section>
        </>
      )}
    </section>
  );
}
