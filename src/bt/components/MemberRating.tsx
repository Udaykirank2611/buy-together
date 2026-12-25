import { Star } from "lucide-react";
import { useMarket } from "../data";
import "./member-rating.css";

export function MemberRating({ userId, poster = false }: { userId: string; poster?: boolean }) {
  const { profiles, ratings, ratingsError } = useMarket();
  const score = ratings[userId];
  const name = poster && profiles.find((p) => p.id === userId)?.name;
  return (
    <span className="bt-member-rating">
      {poster && <span>{name ? "By " + name : "Organizer"}</span>}
      {score?.count ? (
        <span>
          <Star size={14} aria-hidden fill="#fbbc39" color="#b06d06" />
          <b>{score.average.toFixed(1)}</b>({score.count} {score.count === 1 ? "rating" : "ratings"}
          )
        </span>
      ) : (
        <span>
          <Star size={14} aria-hidden />
          {ratingsError ? "Rating unavailable" : "No ratings yet"}
        </span>
      )}
    </span>
  );
}
