import { useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, Flag, Send, Share2 } from "lucide-react";
import { useMarket } from "../data/core";
import { Link, useNavigate } from "../router";
import { Dialog } from "../components/ui/Dialog";
import { roomAction, type RoomListing } from "./api";
import { areaName, monthlyLabel, roomDate } from "./RoomPresentation";
import { isRoomSeeker } from "./model";

export const reportCategories = [
  "Fake listing",
  "Incorrect pricing",
  "Suspicious payment request",
  "Harassment",
  "Misleading property information",
  "Unauthorized property listing",
  "Inappropriate content",
  "Other",
];
type DialogName = "interest" | "report" | "share";
type OpenDialog = { name: DialogName; room: RoomListing };
export function useRoomActions() {
  const { user } = useMarket(),
    navigate = useNavigate(),
    cache = useQueryClient();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [notice, setNotice] = useState(""),
    [working, setWorking] = useState<string | null>(null);
  const lock = useRef(false);
  const refresh = async () => {
    await cache.invalidateQueries({ queryKey: ["rooms"] });
  };
  const login = (id: string, action: string) =>
    navigate("/login?next=" + encodeURIComponent("/rooms/" + id + "?action=" + action));
  function open(name: DialogName, room: RoomListing) {
    setNotice("");
    if (name !== "share" && !user) {
      login(room.id, name);
      return;
    }
    setDialog({ name, room });
  }
  async function save(room: RoomListing) {
    if (!user) {
      login(room.id, "save");
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setWorking(room.id);
    try {
      await roomAction("save", { id: room.id, saved: !room.is_saved });
      await refresh();
      setNotice(
        room.is_saved ? "Listing removed from saved rooms." : "Listing added to saved rooms.",
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Unable to save this room. Please try again.");
    } finally {
      lock.current = false;
      setWorking(null);
    }
  }
  function saveButton(room: RoomListing, compact = false) {
    return (
      <button
        className={compact ? "rs-save-circle" : "rs-button subtle"}
        type="button"
        aria-label={room.is_saved ? "Remove saved room" : "Save room"}
        aria-pressed={room.is_saved}
        disabled={working === room.id}
        onClick={() => void save(room)}
      >
        <Bookmark size={17} fill={room.is_saved ? "currentColor" : "none"} />
        {!compact && (room.is_saved ? "Saved" : "Save")}
      </button>
    );
  }
  function interestButton(room: RoomListing) {
    if (user?.id === room.owner_id)
      return (
        <Link className="rs-button primary" to={"/dashboard/rooms?tab=" + (isRoomSeeker(room.data.basic.type) ? "requirements" : "listings")}>
          Manage listing
        </Link>
      );
    if (room.interest_status === "pending" || room.interest_status === "accepted")
      return (
        <Link className="rs-button soft" to={"/dashboard/rooms?tab=" + (room.interest_status === "pending" ? "interested" : "connections")}>
          <Check size={16} />
          {room.interest_status === "pending" ? "Request pending" : "View connection"}
        </Link>
      );
    if (room.status !== "published")
      return <span className="rs-button unavailable">Listing unavailable</span>;
    return (
      <button type="button" className="rs-button primary" onClick={() => open("interest", room)}>
        I'm Interested
      </button>
    );
  }
  function detailButtons(room: RoomListing) {
    return (
      <>
        {saveButton(room)}
        <button type="button" className="rs-button subtle" onClick={() => open("share", room)}>
          <Share2 size={16} />
          Share
        </button>
        {user?.id !== room.owner_id && (
          <button type="button" className="rs-button subtle" onClick={() => open("report", room)}>
            <Flag size={16} />
            Report
          </button>
        )}
      </>
    );
  }
  const dialogs = (
    <>
      {notice && (
        <div className="rs-toast" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {dialog && (
        <RoomActionDialog
          key={dialog.name + dialog.room.id}
          {...dialog}
          close={() => setDialog(null)}
          success={async (message) => {
            setDialog(null);
            setNotice(message);
            await refresh();
          }}
        />
      )}
    </>
  );
  return { open, saveButton, interestButton, detailButtons, dialogs };
}

function RoomActionDialog({
  name,
  room,
  close,
  success,
}: {
  name: DialogName;
  room: RoomListing;
  close: () => void;
  success: (message: string) => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false);
  const lock = useRef(false);
  const dateNow = new Date();
  const today = [
    dateNow.getFullYear(),
    String(dateNow.getMonth() + 1).padStart(2, "0"),
    String(dateNow.getDate()).padStart(2, "0"),
  ].join("-");
  const url =
    typeof window === "undefined" ? "" : new URL("/rooms/" + room.id, window.location.origin).href;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await roomAction(name, { id: room.id, ...values });
      await success(
        name === "interest"
          ? "Interest sent. You can track the request in your Room Sharing dashboard."
          : "Report sent to the moderation team.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to submit. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      title={
        name === "interest"
          ? "Send an interest request"
          : name === "report"
            ? "Report this listing"
            : "Share this listing"
      }
    >
      {name === "share" ? (
        <div className="rs-dialog-form">
          <p>Send a link to {room.data.basic.title}.</p>
          <label>
            Listing link
            <input readOnly value={url} onFocus={(e) => e.target.select()} />
          </label>
          <button
            type="button"
            className="rs-button primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                setError("Select the listing link above and copy it.");
              }
            }}
          >
            {copied ? "Link copied" : "Copy link"}
          </button>
          {error && <p role="status">{error}</p>}
        </div>
      ) : (
        <form className="rs-dialog-form" onSubmit={submit}>
          <div className="rs-dialog-summary">
            <strong>{room.data.basic.title}</strong>
            <span>{areaName(room.data)}</span>
            {name === "interest" && <b>{monthlyLabel(room.data)}</b>}
          </div>
          {name === "interest" ? (
            <>
              <div className="rs-form-grid">
                <label>
                  Intended move-in date
                  <input type="date" name="moveIn" min={today} required />
                </label>
                <label>
                  Stay length (months)
                  <input type="number" name="duration" min="1" max="120" required />
                </label>
              </div>
              <label>
                Occupation
                <select name="occupation" defaultValue="Prefer not to say">
                  <option>Prefer not to say</option>
                  <option>Working professional</option>
                  <option>Student</option>
                  <option>Other</option>
                </select>
              </label>
              <label>
                Introduction (optional)
                <textarea
                  rows={2}
                  name="introduction"
                  maxLength={500}
                  placeholder="Tell the poster a little about yourself"
                />
              </label>
              <label>
                Message to the poster (optional)
                <textarea
                  rows={3}
                  name="message"
                  maxLength={1000}
                  placeholder="Ask about availability, bills or a visit"
                />
              </label>
              <small>
                Private messaging opens when the poster accepts your request. Listing availability
                starts {roomDate(room.data.basic.availableFrom)}.
              </small>
            </>
          ) : (
            <>
              <label>
                Reason
                <select name="category" required defaultValue="">
                  <option value="" disabled>
                    Select a reason
                  </option>
                  {reportCategories.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Additional details (optional)
                <textarea name="description" rows={3} maxLength={1200} />
              </label>
            </>
          )}
          {error && (
            <p className="rs-error" role="alert">
              {error}
            </p>
          )}
          <button className="rs-button primary" disabled={busy}>
            {name === "interest" ? <Send size={16} /> : <Flag size={16} />}{" "}
            {busy ? "Sending…" : name === "interest" ? "Send interest request" : "Submit report"}
          </button>
        </form>
      )}
    </Dialog>
  );
}
