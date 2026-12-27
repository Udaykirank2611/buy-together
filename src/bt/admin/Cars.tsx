import { useState } from "react";
import { ZoomImage } from "../components/ZoomImage";
import { ArrowUpRight, CarFront, MapPin, Pencil, Plus, Search, UsersRound } from "lucide-react";
import { Link } from "@/bt/router";
import { api } from "../data/core";
import { money } from "../data/domain";
import type { Group, GroupStatus, Market } from "../data/types";
import { Dialog, quoteTask, type Task } from "./Dialogs";
import { CarEditor, VehicleInterests } from "./CarManagementDialogs";
import "./cars.css";

const statuses: GroupStatus[] = [
  "Recruiting",
  "Ready for Quotations",
  "Negotiating",
  "Quotes Received",
  "Closed",
  "Cancelled",
];

function CarDetails({
  group,
  market,
  quotationCount,
  onClose,
  onTask,
}: {
  group: Group;
  market: Market;
  quotationCount: number;
  onClose: () => void;
  onTask: (task: Task) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"details" | "edit" | "buyers">("details");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const href = "/dashboard/groups/" + encodeURIComponent(group.id);
  const organizer = market.profiles.find((p) => p.id === group.ownerId);
  const fields = [
    ["Status", group.status],
    ["Location", [group.area, group.city].filter(Boolean).join(", ")],
    ["Brand", group.brand],
    ["Variant", group.variant],
    ["Fuel", group.fuel],
    ["Transmission", group.transmission],
    ["Budget per buyer", money(group.budget)],
    ["Target discount per buyer", money(group.targetDiscount)],
    ["Buyers", group.joined + " of " + group.capacity],
    ["Dealer quotations", String(quotationCount)],
    ["Organizer", organizer?.name],
  ];

  function startTask(task: Task) {
    onClose();
    onTask(task);
  }

  async function requestQuotations() {
    setBusy(true);
    setError("");
    try {
      await api.requestQuotes(group.id);
      setNotice("Quotations requested.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The request could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  if (view === "edit") {
    return (
      <CarEditor
        group={group}
        onCancel={() => setView("details")}
        onSaved={() => {
          setNotice("Car details saved.");
          setError("");
          setView("details");
        }}
      />
    );
  }
  if (view === "buyers") {
    return <VehicleInterests group={group} onBack={() => setView("details")} />;
  }

  return (
    <Dialog title={group.title} close={onClose}>
      <div className="ad-car-tools">
        <button className="ad-btn ad-primary" disabled={busy} onClick={() => setView("edit")}>
          <Pencil size={15} aria-hidden="true" /> Edit car details
        </button>
        <button className="ad-btn" disabled={busy} onClick={() => setView("buyers")}>
          <UsersRound size={16} aria-hidden="true" /> Interested buyers
        </button>
      </div>
      {group.description && <p>{group.description}</p>}
      <dl className="ad-fields">
        {fields
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p className="ad-error" role="alert">
          {error}
        </p>
      )}
      <div className="ad-car-links">
        <Link className="ad-btn" to={href}>
          View listing <ArrowUpRight size={15} />
        </Link>
        {quotationCount > 0 && (
          <Link className="ad-btn" to={href + "?tab=Dealer%20Quotes"}>
            Compare quotations <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      {group.status !== "Closed" && group.status !== "Cancelled" && (
        <div className="ad-car-actions">
          {group.status === "Ready for Quotations" && group.joined >= group.capacity && (
            <button className="ad-btn ad-primary" disabled={busy} onClick={requestQuotations}>
              {busy ? "Requesting…" : "Request quotations"}
            </button>
          )}
          {["Negotiating", "Quotes Received"].includes(group.status) &&
            (market.dealers.some((dealer) => dealer.status === "verified") ? (
              <button
                className="ad-btn ad-primary"
                onClick={() => startTask(quoteTask(market, group.id))}
              >
                Record quotation
              </button>
            ) : (
              <Link className="ad-btn" to="/admin/dealers">
                Manage dealerships <ArrowUpRight size={15} />
              </Link>
            ))}
          <button
            className="ad-btn ad-danger-soft"
            disabled={busy}
            onClick={() =>
              startTask({
                action: "closeGroup",
                id: group.id,
                title: "Close group",
                danger: true,
                description: "Close " + group.title + " in " + group.city + " to new participants.",
              })
            }
          >
            Close group
          </button>
        </div>
      )}
    </Dialog>
  );
}

export function Cars({ market, onTask }: { market: Market; onTask: (task: Task) => void }) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const cars = market.groups.filter((group) => group.category === "Cars");
  const cities = Array.from(new Set(cars.map((group) => group.city).filter(Boolean))).sort();
  const search = query.trim().toLowerCase();
  const results = cars
    .filter(
      (group) =>
        (!city || city === group.city) &&
        (!status || status === group.status) &&
        (!search ||
          [
            group.title,
            group.brand,
            group.variant,
            group.fuel,
            group.transmission,
            group.city,
            group.area,
          ]
            .join(" ")
            .toLowerCase()
            .includes(search)),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selected = cars.find((group) => group.id === selectedId);
  const quoteCounts = new Map<string, number>();
  for (const quote of market.quotes) {
    quoteCounts.set(quote.groupId, (quoteCounts.get(quote.groupId) ?? 0) + 1);
  }

  return (
    <section className="ad-card ad-cars" aria-label="Car buying groups">
      <div className="ad-car-heading">
        <div>
          <h2>Car buying groups</h2>
          <p aria-live="polite">
            {results.length} of {cars.length} {cars.length === 1 ? "group" : "groups"}
          </p>
        </div>
        <Link className="ad-btn ad-primary" to="/dashboard/groups/new?category=Cars">
          <Plus size={16} /> Create car group
        </Link>
      </div>
      <div className="ad-car-filters">
        <label className="ad-car-search">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search cars"
            placeholder="Search model, variant or location"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">All cities</option>
          {cities.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        <select
          aria-label="Group status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {statuses.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      {results.length ? (
        <div className="ad-car-list">
          {results.map((group) => (
            <article key={group.id} className="ad-car-row" aria-label={group.title}>
              <ZoomImage
                thumbnail
                src={group.image || "/images/car.webp"}
                alt={group.title}
                loading="lazy"
                onError={(e) => {
                  if (!e.currentTarget.src.endsWith("/images/car.webp"))
                    e.currentTarget.src = "/images/car.webp";
                }}
              />
              <div className="ad-car-model">
                <span
                  className={
                    "ad-status ad-status-" + group.status.toLowerCase().replaceAll(" ", "-")
                  }
                >
                  {group.status}
                </span>
                <h3>{group.title}</h3>
                <p>{[group.variant, group.fuel, group.transmission].filter(Boolean).join(" · ")}</p>
                <p className="ad-car-location">
                  <MapPin size={13} aria-hidden="true" /> {group.city}
                </p>
              </div>
              <dl className="ad-car-numbers">
                <div>
                  <dt>Budget per buyer</dt>
                  <dd>{money(group.budget)}</dd>
                </div>
                <div>
                  <dt>Buyers</dt>
                  <dd>
                    {group.joined} / {group.capacity}
                  </dd>
                </div>
                <div>
                  <dt>Quotations</dt>
                  <dd>{quoteCounts.get(group.id) ?? 0}</dd>
                </div>
              </dl>
              <button className="ad-btn" onClick={() => setSelectedId(group.id)}>
                Manage car
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="ad-car-empty">
          <CarFront size={28} aria-hidden="true" />
          <h3>{cars.length ? "No matching car groups" : "No car groups yet"}</h3>
          {cars.length > 0 && (
            <button
              className="ad-btn"
              onClick={() => {
                setQuery("");
                setCity("");
                setStatus("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {selected && (
        <CarDetails
          key={selected.id}
          group={selected}
          market={market}
          quotationCount={quoteCounts.get(selected.id) ?? 0}
          onClose={() => setSelectedId("")}
          onTask={onTask}
        />
      )}
    </section>
  );
}
