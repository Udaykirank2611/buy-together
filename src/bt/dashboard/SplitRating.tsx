import { useId, useState } from "react";
import { Check, CircleCheck, Star } from "lucide-react";
import { api, type SplitHistory } from "../data";
import { needsRating } from "../../../expo/market/splitDisplay";
import { Dialog, Initials, niceDate } from "./ui";

export function SplitAction({ split, open }: { split: SplitHistory; open?: () => void }) {
  const [show, setShow] = useState(false);
  const complete = !!split.completedAt;
  if (!split.canComplete && !(complete && split.partners.length)) return null;
  const rated = complete && !needsRating(split);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={rated ? "bt-btn" : "bt-btn bt-primary"}
        onClick={open ?? (() => setShow(true))}
      >
        {complete ? <Star size={16} /> : <CircleCheck size={16} />}
        {!complete ? "Mark as completed" : rated ? "View your ratings" : "Rate this split"}
      </button>
      {show && <SplitDialog split={split} close={() => setShow(false)} />}
    </>
  );
}

function RatePartner({
  partner,
  disabled,
  submit,
}: {
  partner: SplitHistory["partners"][number];
  disabled: boolean;
  submit: (stars: number) => void;
}) {
  const id = useId();
  const [stars, setStars] = useState(0);
  const name = partner.name || "Community member";
  return (
    <form
      className="bt-rate-partner"
      aria-label={"Rate " + name}
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && !partner.stars && stars) submit(stars);
      }}
    >
      <div className="bt-row">
        {partner.avatar ? (
          <img alt="" src={partner.avatar} className="bt-avatar small" />
        ) : (
          <Initials name={name} small />
        )}
        <strong>{name}</strong>
      </div>
      {partner.stars ? (
        <span className="bt-rated" role="status">
          <Check size={16} /> You gave {partner.stars} out of 5 stars
        </span>
      ) : (
        <div className="bt-row bt-wrap">
          <div className="bt-stars" role="radiogroup" aria-label={"Your rating for " + name}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name={id}
                  value={n}
                  aria-label={n + (n === 1 ? " star" : " stars")}
                  checked={stars === n}
                  disabled={disabled}
                  onChange={() => setStars(n)}
                />
                <Star
                  size={26}
                  aria-hidden
                  fill={stars >= n ? "#fbbc39" : "none"}
                  color={stars >= n ? "#b06d06" : "#7c8da5"}
                />
              </label>
            ))}
          </div>
          <button className="bt-btn bt-primary bt-small" disabled={disabled || !stars}>
            Submit rating
          </button>
        </div>
      )}
    </form>
  );
}

export function SplitDialog({ split, close }: { split: SplitHistory; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(change: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await change();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={split.completedAt ? "Split completed" : "Mark as completed?"}
      close={() => {
        if (!busy) close();
      }}
    >
      <strong className="bt-split-title">{split.title}</strong>
      {split.completedAt ? (
        <>
          <p>
            {niceDate(split.completedAt)} · {split.store || split.city}
            {needsRating(split) && (
              <>
                {" "}
                — Rate your experience with{" "}
                {split.role === "posted" ? "each buyer" : "the organizer"}. Each rating counts
                toward their public average and can only be submitted once.
              </>
            )}
          </p>
          {split.partners.map((partner) => (
            <RatePartner
              key={partner.id}
              partner={partner}
              disabled={busy}
              submit={(stars) => void save(() => api.rateSplit(split.id, partner.id, stars))}
            />
          ))}
        </>
      ) : (
        <p>
          Confirm you’ve finished the purchase with{" "}
          <strong>{split.partners.map((p) => p.name || "Community member").join(", ")}</strong>.
          This closes the offer for everyone. You and each buyer can then rate each other.
        </p>
      )}
      {error && (
        <p className="bt-error" role="alert">
          {error}
        </p>
      )}
      <div className="bt-row bt-wrap bt-split-actions">
        <button className="bt-btn" disabled={busy} onClick={close}>
          {!split.completedAt ? "Cancel" : needsRating(split) ? "Rate later" : "Done"}
        </button>
        {!split.completedAt && split.canComplete && (
          <button
            className="bt-btn bt-primary"
            disabled={busy}
            onClick={() => void save(() => api.completeSplit(split.id))}
          >
            {busy ? "Saving…" : "Confirm completion"}
          </button>
        )}
      </div>
    </Dialog>
  );
}
