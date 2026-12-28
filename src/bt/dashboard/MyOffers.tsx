import { useState } from "react";
import { ArrowRight, CheckCircle2, Grid2X2, Plus, Search, Tag } from "lucide-react";
import { Link, useSearchParams } from "@/bt/router";
import { money, type SplitHistory, useMarket } from "../data";
import {
  matchesSplit,
  needsRating,
  splitList,
  splitStatus,
  sharePrice,
} from "../../../expo/market/splitDisplay";
import { detailLink, ProductImage } from "./Marketplace";
import { SplitAction, SplitDialog } from "./SplitRating";
import { DeleteSplit } from "./DeleteSplit";
import { EditSplit } from "./EditSplit";
import { Empty, Heading, niceDate } from "./ui";

const tabs = [
  ["all", "All"],
  ["posted", "Posted"],
  ["joined", "Joined"],
  ["completed", "Completed"],
  ["rate", "To rate"],
] as const;

function SplitRows({ rows, open }: { rows: SplitHistory[]; open?: (id: string) => void }) {
  const { offers } = useMarket();
  const listings = new Map(offers.map((o) => [o.id, o]));
  return (
    <div className="bt-panel bt-split-rows">
      {rows.map((split) => {
        const item = listings.get(split.id);
        const status = splitStatus(split);
        return (
          <article className="bt-split-row" key={split.id}>
            {item ? (
              <ProductImage listing={item} className="bt-split-thumb" />
            ) : (
              <span className="bt-split-thumb">
                <Tag />
              </span>
            )}
            <div className="bt-split-main">
              <div className="bt-row bt-wrap">
                <span
                  className={
                    split.left
                      ? "bt-former-member"
                      : split.completedAt
                        ? "bt-rated"
                        : "bt-split-status"
                  }
                >
                  {!split.left && split.completedAt && <CheckCircle2 size={13} />}
                  {status}
                </span>
                <small>
                  {niceDate(split.left ? split.createdAt : (split.completedAt ?? split.createdAt))}{" "}
                  · {split.role === "posted" ? "You posted" : "You joined"}
                </small>
              </div>
              <h3>
                {item ? <Link to={detailLink("offer", split.id)}>{split.title}</Link> : split.title}
              </h3>
              <small>{[split.store, split.city].filter(Boolean).join(" · ")}</small>
              {item?.reviewReason && <small className="bt-split-reason">{item.reviewReason}</small>}
            </div>
            <div className="bt-split-cost">
              {split.left ? (
                <small>No active reservation</small>
              ) : (
                <>
                  <small>Your share</small>
                  <strong>{money(sharePrice(split))}</strong>
                  <small>
                    {split.pieces} of {split.quantity} pieces
                  </small>
                </>
              )}
            </div>
            <div className="bt-split-cta">
              <SplitAction split={split} open={open && (() => open(split.id))} />
              {item && (
                <Link className="bt-text" to={detailLink("offer", split.id)}>
                  View offer <ArrowRight size={14} />
                </Link>
              )}
              {open && item && split.role === "posted" && <EditSplit offer={item} />}
              {open && split.role === "posted" && !split.completedAt && (
                <DeleteSplit id={split.id} title={split.title} />
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function RecentSplits() {
  const { splits, splitsError } = useMarket();
  const pending = splits.filter(needsRating).length;
  return (
    <section className="bt-over-section">
      <div className="bt-section-title bt-wrap">
        <h2>My split offers</h2>
        <div className="bt-row bt-wrap">
          {pending > 0 && (
            <Link className="bt-btn bt-small bt-tint" to="/dashboard/my-offers?tab=rate">
              To rate ({pending})
            </Link>
          )}
          <Link className="bt-text" to="/dashboard/my-offers">
            View history <ArrowRight size={15} />
          </Link>
        </div>
      </div>
      {splitsError ? (
        <p className="bt-error" role="alert">
          {splitsError}
        </p>
      ) : splits.length ? (
        <SplitRows rows={splitList(splits).slice(0, 3)} />
      ) : (
        <p className="bt-muted">Offers you post or join will appear here.</p>
      )}
    </section>
  );
}

export function MyOffers() {
  const { splits, splitsError } = useMarket();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const tab = tabs.find(([key]) => key === params.get("tab"))?.[0] || "all";
  const status = params.get("status") || "";
  const selected = splits.find((s) => s.id === params.get("offer"));
  const rows = splitList(splits, tab).filter(
    (s) =>
      (!status || splitStatus(s) === status) &&
      [s.title, s.city, s.store, ...s.partners.map((p) => p.name)]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function update(key: string, value: string) {
    setParams(
      (p) => {
        if (key === "tab") p.delete("status");
        if (value) p.set(key, value);
        else p.delete(key);
        return p;
      },
      { replace: true },
    );
  }
  return (
    <>
      <Heading
        kicker="Split history"
        title="My offers"
        sub="Track your offers, manage interested buyers and rate the people you’ve dealt with."
        action={
          <Link className="bt-btn bt-primary" to="/dashboard/offers/new">
            <Plus size={17} /> Create split offer
          </Link>
        }
      />
      <nav className="bt-tabs bt-split-tabs" aria-label="Split history">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "active" : ""}
            aria-pressed={tab === key}
            onClick={() => update("tab", key)}
          >
            {label} ({splits.filter((s) => matchesSplit(s, key)).length})
          </button>
        ))}
      </nav>
      <div className="bt-tools bt-split-tools">
        <label className="bt-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search split history"
            placeholder="Search offers, stores or people"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {tab !== "completed" && tab !== "rate" && (
          <select
            aria-label="Offer status"
            value={status}
            onChange={(e) => update("status", e.target.value)}
          >
            <option value="">All statuses</option>
            {Array.from(new Set(splits.map(splitStatus)))
              .sort()
              .map((label) => (
                <option key={label}>{label}</option>
              ))}
          </select>
        )}
        <Link className="bt-btn" to="/dashboard/my-offers/listings">
          <Grid2X2 size={16} /> Active listings
        </Link>
      </div>
      {splitsError ? (
        <p className="bt-error" role="alert">
          {splitsError}
        </p>
      ) : rows.length ? (
        <SplitRows rows={rows} open={(id) => update("offer", id)} />
      ) : (
        <Empty
          title={
            search || status
              ? "No matches"
              : tab === "rate"
                ? "No ratings due"
                : "No offers here yet"
          }
        >
          {search || status
            ? "Try a different search or status."
            : tab === "rate"
              ? "You’re up to date. New buyers and sellers you connect with will appear here."
              : "Offers you post or join will appear in your split history."}
        </Empty>
      )}
      {selected && (selected.role === "posted" || selected.partners.length > 0) && (
        <SplitDialog key={selected.id} split={selected} close={() => update("offer", "")} />
      )}
    </>
  );
}
