import { Shell } from "../Shell";
import { Link } from "../router";

export function RoomsComingSoon() {
  return (
    <Shell>
      <main className="bt-status-page">
        <h1>Room sharing is coming soon</h1>
        <p>Explore split offers and buying groups near you in the meantime.</p>
        <Link className="bt-btn" to="/">
          Back to Dealationship
        </Link>
      </main>
    </Shell>
  );
}
