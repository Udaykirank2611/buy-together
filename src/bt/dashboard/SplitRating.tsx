import { useId, useRef, useState } from "react";
import { Check, CircleCheck, Star, Users } from "lucide-react";
import { api, type SplitHistory, type SplitPartner } from "../data";
import { canRemoveBuyer, needsRating } from "../../../expo/market/splitDisplay";
import { Dialog, Initials, niceDate } from "./ui";

export function SplitAction({ split, open }: { split: SplitHistory; open?: () => void }) {
  const [show, setShow] = useState<"people" | "complete">();
  const owner = split.role === "posted";
  if (!owner && !split.partners.length) return null;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={needsRating(split) ? "bt-btn bt-primary" : "bt-btn"}
        onClick={open ?? (() => setShow("people"))}
      >
        {owner ? <Users size={16} /> : <Star size={16} />}
        {owner ? "Interested people" : needsRating(split) ? "Rate seller" : "View your rating"}
      </button>
      {owner && split.canComplete && !split.completedAt && (
        <button
          type="button"
          className="bt-btn bt-tint"
          aria-haspopup="dialog"
          onClick={() => setShow("complete")}
        >
          <CircleCheck size={16} /> Mark as completed
        </button>
      )}
      {show && (
        <SplitDialog
          split={split}
          completing={show === "complete"}
          close={() => setShow(undefined)}
        />
      )}
    </>
  );
}

function RatePartner({
  split,
  partner,
  disabled,
  remove,
  submit,
}: {
  split: SplitHistory;
  partner: SplitPartner;
  disabled: boolean;
  remove: () => void;
  submit: (stars: number) => void;
}) {
  const id = useId();
  const [stars, setStars] = useState(0);
  const name = partner.name || "Community member";
  return (
    <section className="bt-rate-partner">
      <div className="bt-row bt-partner-head">
        {partner.avatar ? (
          <img alt="" src={partner.avatar} className="bt-avatar small" />
        ) : (
          <Initials name={name} small />
        )}
        <div className="bt-partner-info">
          <strong>{name}</strong>
          {split.role === "posted" && (
            <small className={partner.left ? "bt-former-member" : "bt-current-member"}>
              {partner.left
                ? "Left"
                : partner.pieces
                  ? partner.pieces + (partner.pieces === 1 ? " piece" : " pieces")
                  : "Joined"}
            </small>
          )}
        </div>
        {canRemoveBuyer(split, partner) && (
          <button
            type="button"
            className="bt-btn bt-small bt-danger-outline"
            disabled={disabled}
            onClick={remove}
            aria-label={"Remove " + name}
          >
            Remove
          </button>
        )}
      </div>
      <form
        aria-label={"Rate " + name}
        onSubmit={(event) => {
          event.preventDefault();
          if (!disabled && !partner.stars && stars) submit(stars);
        }}
      >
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
    </section>
  );
}

export function SplitDialog({
  split,
  completing = false,
  close,
}: {
  split: SplitHistory;
  completing?: boolean;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<string>();
  const lock = useRef(false);
  const owner = split.role === "posted";
  const active = split.partners.filter((person) => !person.left);
  const buyer = active.find((person) => person.id === removing && canRemoveBuyer(split, person));
  const confirm = owner && completing && !split.completedAt && split.canComplete;
  const title = buyer
    ? "Remove this buyer?"
    : confirm
      ? "Mark as completed?"
      : owner
        ? "Interested people"
        : needsRating(split)
          ? "Rate seller"
          : "Your rating";

  async function save(change: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await change();
      setRemoving(undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function dismiss() {
    if (lock.current) return;
    if (buyer) {
      setError("");
      setRemoving(undefined);
    } else close();
  }

  return (
    <Dialog title={title} close={dismiss}>
      <strong className="bt-split-title">{split.title}</strong>
      {buyer ? (
        <p>
          Removing <strong>{buyer.name || "this buyer"}</strong> releases their pieces and removes
          them from the group chat. You can still rate each other.
        </p>
      ) : confirm ? (
        <p>
          Confirm you’ve finished the purchase with{" "}
          <strong>{active.map((p) => p.name || "Community member").join(", ")}</strong>. This closes
          the offer for everyone.
        </p>
      ) : (
        <>
          {split.completedAt && !split.left && <p>Completed {niceDate(split.completedAt)}</p>}
          {owner &&
            (split.partners.length ? (
              <p className="bt-partner-count">
                {active.length} currently joined · {split.partners.length - active.length} left
              </p>
            ) : (
              <p>People who tap Interested on your offer will appear here.</p>
            ))}
          {needsRating(split) && (
            <p>
              Rate your experience with {owner ? "each buyer" : "the seller"}. Each rating is final
              and counts toward their public average.
            </p>
          )}
          {split.partners.map((partner) => (
            <RatePartner
              key={partner.id}
              split={split}
              partner={partner}
              disabled={busy}
              remove={() => {
                setError("");
                setRemoving(partner.id);
              }}
              submit={(stars) => void save(() => api.rateSplit(split.id, partner.id, stars))}
            />
          ))}
        </>
      )}
      {error && (
        <p className="bt-error" role="alert">
          {error}
        </p>
      )}
      <div className="bt-row bt-wrap bt-split-actions">
        <button type="button" className="bt-btn" disabled={busy} onClick={dismiss}>
          {buyer || confirm ? "Cancel" : "Done"}
        </button>
        {buyer && (
          <button
            type="button"
            className="bt-btn bt-danger"
            disabled={busy}
            onClick={() => void save(() => api.removeOfferMember(split.id, buyer.id))}
          >
            {busy ? "Removing…" : "Remove buyer"}
          </button>
        )}
        {confirm && (
          <button
            type="button"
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
