import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useMarket } from "../data/store";
import { waitlistStats, exportEntries } from "./api";
import { travelCsv, travelError } from "./model";
import "./travel.css";

export function Breakdown({
  title,
  values,
  byDate = false,
}: {
  title: string;
  values: Record<string, number>;
  byDate?: boolean;
}) {
  const items = Object.entries(values || {}).sort((a, b) =>
    byDate ? b[0].localeCompare(a[0]) : b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  return (
    <section>
      <h2>{title}</h2>
      {items.length ? (
        <ul>
          {items.map(([name, value]) => (
            <li key={name}>
              <span>{name}</span>
              <strong>{Number(value).toLocaleString("en-IN")}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>No data yet.</p>
      )}
    </section>
  );
}
export function TravelAdmin() {
  const { isAdmin, user } = useMarket();
  const stats = useQuery({
    queryKey: ["travel-admin-stats", user?.id],
    queryFn: waitlistStats,
    enabled: isAdmin,
    retry: 1,
  });
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setExporting(true);
    setError("");
    try {
      const csv = travelCsv(await exportEntries());
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "travel-waitlist-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(travelError(err));
    } finally {
      setExporting(false);
    }
  }
  if (!isAdmin) return <p>Administrator access required.</p>;
  const data = stats.data;
  return (
    <section className="tv-admin">
      <header>
        <div>
          <h1>Travel &amp; Tourism</h1>
          <p>Launch waitlist</p>
        </div>
        <button className="bt-btn" disabled={!data || exporting} onClick={download}>
          <Download size={16} />
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </header>
      {error && (
        <p role="alert" className="tv-error">
          {error}
        </p>
      )}
      {stats.isPending && <p role="status">Loading registrations…</p>}
      {stats.isError && (
        <p role="alert">
          {travelError(stats.error)}{" "}
          <button className="tv-text" onClick={() => stats.refetch()}>
            Try again
          </button>
        </p>
      )}
      {data && (
        <>
          <div className="tv-metrics">
            {[
              ["Total registrations", data.total],
              ["New in the last 7 days", data.new],
              ["Consenting to notifications", data.active],
              ["Consent withdrawn", data.withdrawn],
            ].map(([name, value]) => (
              <div key={name}>
                <strong>{value.toLocaleString("en-IN")}</strong>
                <span>{name}</span>
              </div>
            ))}
          </div>
          <div className="tv-breakdowns">
            <Breakdown title="Registrations by date (IST)" values={data.days} byDate />
            <Breakdown title="Preferred destinations" values={data.destinations} />
            <Breakdown title="Travel interests" values={data.interests} />
          </div>
          <small>
            Destination and interest totals reflect current subscribers. The CSV includes each
            registration’s consent status and dates.
          </small>
        </>
      )}
    </section>
  );
}
