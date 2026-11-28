import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, CheckCircle2 } from "lucide-react";
import { Link } from "../router";
import { myRegistration, subscribe, unsubscribe } from "./api";
import { confirmTravelEmail, requestTravelEmail } from "./mail.functions";
import {
  destinations,
  interests,
  joinedMessage,
  travelError,
  type MailAction,
  type MailLink,
} from "./model";
function Options({
  label,
  options,
  selected,
  change,
}: {
  label: string;
  options: readonly string[];
  selected: string[];
  change: (value: string[]) => void;
}) {
  return (
    <fieldset className="tv-options">
      <legend>
        {label} <small>Optional</small>
      </legend>
      {options.map((value) => (
        <label key={value}>
          <input
            type="checkbox"
            checked={selected.includes(value)}
            onChange={(e) =>
              change(e.target.checked ? [...selected, value] : selected.filter((v) => v !== value))
            }
          />
          <span>{value}</span>
        </label>
      ))}
    </fieldset>
  );
}
export function TravelWaitlist({
  user,
  ready,
  open,
  link,
}: {
  user: { id: string; name: string } | null;
  ready: boolean;
  open: boolean;
  link: MailLink | null;
}) {
  const cache = useQueryClient();
  const key = ["travel-registration", user?.id];
  const registration = useQuery({
    queryKey: key,
    queryFn: () => myRegistration(user!.id),
    enabled: !!user,
    retry: 1,
  });
  const [email, setEmail] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<MailAction>(open ? "subscribe" : "unsubscribe");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  async function perform(work: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      await work();
    } catch (err) {
      setError(travelError(err));
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void perform(async () => {
      if (user) {
        await subscribe({ interests: selected, destinations: places }, consent);
        await cache.invalidateQueries({ queryKey: key });
        setMessage(joinedMessage);
      } else {
        await requestTravelEmail({
          data: {
            email: email.trim(),
            action: mode,
            consent,
            interests: selected as (typeof interests)[number][],
            destinations: places as (typeof destinations)[number][],
          },
        });
        setMessage(
          "Check your inbox. Open the verification email and confirm your choice within 30 minutes.",
        );
      }
    });
  }
  function redeem() {
    if (!link) return;
    void perform(async () => {
      await confirmTravelEmail({ data: link });
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search + "#waitlist",
      );
      setConfirmed(true);
      setMessage(
        link.action === "subscribe"
          ? joinedMessage
          : "You have unsubscribed from travel launch notifications.",
      );
      await cache.invalidateQueries({ queryKey: key });
    });
  }
  const isRegistered = !!user && registration.data?.consent;
  const memberRemove = () =>
    void perform(async () => {
      await unsubscribe();
      await cache.invalidateQueries({ queryKey: key });
      setMessage("You have unsubscribed from travel launch notifications.");
      setConsent(false);
    });
  return (
    <section className="tv-wait" id="waitlist" aria-labelledby="tv-wait-title">
      <div className="tv-wait-copy">
        <BellRing aria-hidden="true" size={30} />
        <h2 id="tv-wait-title">Get early access</h2>
        <p>Join the launch list for Travel &amp; Tourism. You can unsubscribe here at any time.</p>
      </div>
      <div className="tv-form">
        {error && (
          <p role="alert" className="tv-error">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="tv-notice">
            <CheckCircle2 aria-hidden="true" size={19} />
            {message}
          </p>
        )}
        {link && !confirmed ? (
          <div>
            <h3>
              Confirm your {link.action === "subscribe" ? "registration" : "unsubscribe request"}
            </h3>
            <p>Your choice takes effect when you confirm.</p>
            <button type="button" className="bt-btn" onClick={redeem} disabled={pending}>
              {pending
                ? "Confirming…"
                : "Confirm " + (link.action === "subscribe" ? "registration" : "unsubscribe")}
            </button>
          </div>
        ) : !ready || (user && registration.isPending) ? (
          <p role="status">Checking your registration…</p>
        ) : user && registration.isError ? (
          <div role="alert">
            <p>We couldn’t check your registration.</p>
            <button type="button" className="tv-text" onClick={() => registration.refetch()}>
              Try again
            </button>
          </div>
        ) : isRegistered ? (
          <div>
            {message !== joinedMessage && <p className="tv-notice">{joinedMessage}</p>}
            <button type="button" className="tv-text" disabled={pending} onClick={memberRemove}>
              Unsubscribe from launch notifications
            </button>
          </div>
        ) : !open && user ? (
          <p>New registrations are currently closed.</p>
        ) : (
          <form onSubmit={submit}>
            {!open && <p>New registrations are currently closed.</p>}
            {user ? (
              <p>
                We'll use the verified email on <strong>{user.name}</strong>’s account.
              </p>
            ) : (
              <>
                <label className="tv-email">
                  Email address
                  <input
                    autoComplete="email"
                    required
                    type="email"
                    value={email}
                    maxLength={254}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </label>
                <p className="tv-hint">
                  We’ll email you a link to verify your choice. You can also{" "}
                  <Link to="/login?next=%2Ftravel%23waitlist">sign in to use your account</Link>.
                </p>
              </>
            )}
            {mode === "subscribe" && open && (
              <>
                <details>
                  <summary>
                    Choose your travel preferences <small>Optional</small>
                  </summary>
                  <Options
                    label="Travel interests"
                    options={interests}
                    selected={selected}
                    change={setSelected}
                  />
                  <Options
                    label="Preferred destinations"
                    options={destinations}
                    selected={places}
                    change={setPlaces}
                  />
                </details>
                <label className="tv-consent">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  Email me when Dealationship Travel &amp; Tourism launches.
                </label>
              </>
            )}
            <button className="bt-btn" disabled={pending} type="submit">
              {pending
                ? "Submitting…"
                : mode === "subscribe" && open
                  ? "Notify Me When It Launches"
                  : "Email my unsubscribe link"}
            </button>
            {!user && open && (
              <button
                className="tv-text"
                type="button"
                disabled={pending}
                onClick={() => {
                  setMode(mode === "subscribe" ? "unsubscribe" : "subscribe");
                  setMessage("");
                  setError("");
                }}
              >
                {mode === "subscribe"
                  ? "Unsubscribe from launch notifications"
                  : "Join the waitlist"}
              </button>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
