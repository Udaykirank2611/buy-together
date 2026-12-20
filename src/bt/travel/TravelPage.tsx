import { useEffect, useState } from "react";
import { ZoomImage } from "../components/ZoomImage";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowDown,
  Backpack,
  BedDouble,
  CarFront,
  Compass,
  MapPin,
  Route,
  Tickets,
  UsersRound,
  Wallet,
} from "lucide-react";
import { Link } from "../router";
import Brand from "../components/Brand";
import { useMarket } from "../data/store";
import { travelFlags } from "./api";
import { TravelWaitlist } from "./TravelWaitlist";
import { travelPhotos } from "./photos";
import { destinations, parseMailLink } from "./model";
import "./travel.css";

const previews = [
  {
    title: "Find Travel Companions",
    copy: "Meet people planning to explore the same destination.",
    icon: Compass,
  },
  {
    title: "Group Trips",
    copy: "Plan a trip around the interests you share with other travelers.",
    icon: Backpack,
  },
  {
    title: "Shared Travel Expenses",
    copy: "Split accommodation, transportation and other travel costs.",
    icon: Wallet,
  },
  {
    title: "Road Trip Partners",
    copy: "Find company for the open road and share the cost of the drive.",
    icon: CarFront,
  },
  {
    title: "Group Accommodation",
    copy: "Share space in hotels, homestays, villas and resorts.",
    icon: BedDouble,
  },
  {
    title: "Group Tour Deals",
    copy: "Explore group discounts offered by travel operators.",
    icon: Tickets,
  },
  {
    title: "Weekend Getaways",
    copy: "Meet nearby travelers planning a short weekend escape.",
    icon: Route,
  },
  {
    title: "Travel Communities",
    copy: "Connect over favorite destinations and the way you like to travel.",
    icon: UsersRound,
  },
];
export function TravelPage() {
  const { user, ready } = useMarket();
  const flags = useQuery({ queryKey: ["travel-flags"], queryFn: travelFlags, retry: 1 });
  const [hash, setHash] = useState("");
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const link = parseMailLink(hash);
  useEffect(() => {
    if (flags.isSuccess && (parseMailLink(hash) || hash === "#waitlist"))
      document.getElementById("waitlist")?.scrollIntoView({ block: "start" });
  }, [flags.isSuccess, hash]);
  const open = !!flags.data?.waitlist && !!flags.data.landing;
  const wait = (
    <TravelWaitlist
      key={(user?.id || "guest") + hash + open}
      user={user}
      ready={ready}
      open={open}
      link={link}
    />
  );
  return (
    <main className="tv-page">
      <header className="tv-head">
        <Link to="/" aria-label="Dealationship home">
          <Brand />
        </Link>
        <Link to="/">
          <ArrowLeft size={16} /> Back to home
        </Link>
      </header>
      {flags.isPending ? (
        <p className="tv-loading" role="status">
          Loading Travel &amp; Tourism…
        </p>
      ) : flags.isError ? (
        <section className="tv-loading">
          <h1>Travel &amp; Tourism</h1>
          <p role="alert">We couldn’t load the travel page.</p>
          <button className="bt-btn" onClick={() => flags.refetch()}>
            Try again
          </button>
        </section>
      ) : !flags.data.landing ? (
        <div className="tv-wrap">
          <h1>Travel &amp; Tourism</h1>
          <p>The travel preview is currently unavailable.</p>
          {wait}
        </div>
      ) : (
        <>
          <section className="tv-hero">
            <ZoomImage
              src="/images/travel/zoji-la.jpg"
              alt="The road across Zoji La winds along a Himalayan mountainside"
              fetchPriority="high"
            />
            <div className="tv-hero-body">
              <div className="tv-eyebrow">
                Travel &amp; Tourism <span className="tv-badge">Coming Soon</span>
              </div>
              <h1>Great Journeys Are Better Together.</h1>
              <p>
                Find travel companions, explore new destinations and make unforgettable journeys
                while sharing travel expenses.
              </p>
              {flags.data.waitlist && (
                <a className="tv-cta" href="#waitlist">
                  Notify Me When It Launches <ArrowDown size={17} />
                </a>
              )}
            </div>
            <span className="tv-photo-label">
              <MapPin size={15} /> Zoji La, Himalayas
            </span>
          </section>
          <div className="tv-wrap">
            <section className="tv-section" aria-labelledby="tv-inspiration">
              <h2 id="tv-inspiration">Destination inspiration</h2>
              <div className="tv-places">
                {destinations.map((name) => {
                  const slug = name === "Andaman Islands" ? "andaman" : name.toLowerCase();
                  const photo = travelPhotos.find((p) => p.slug === slug)!;
                  return (
                    <figure key={slug}>
                      <ZoomImage
                        loading="lazy"
                        alt={photo.place + " in " + name}
                        src={"/images/travel/" + slug + ".jpg"}
                      />
                      <figcaption>
                        <strong>{name}</strong>
                        <span>{photo.place}</span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
            <section className="tv-section" aria-labelledby="tv-previews">
              <h2 id="tv-previews">Upcoming features</h2>
              <div className="tv-previews">
                {previews.map(({ title, copy, icon: Icon }) => (
                  <article key={title}>
                    <div className="tv-card-top">
                      <Icon size={24} aria-hidden="true" />
                      <span>Upcoming</span>
                    </div>
                    <h3>{title}</h3>
                    <p>{copy}</p>
                  </article>
                ))}
              </div>
            </section>
            {wait}
            <details className="tv-credits">
              <summary>Photography credits</summary>
              <p>
                Photographs appear cropped to fit. Original images and licenses are available below.
              </p>
              <ul>
                {travelPhotos.map((p) => (
                  <li key={p.slug}>
                    <a href={p.source} target="_blank" rel="noreferrer">
                      {p.place}
                    </a>{" "}
                    · {p.artist} ·{" "}
                    {p.licenseUrl ? (
                      <a href={p.licenseUrl} target="_blank" rel="noreferrer">
                        {p.license}
                      </a>
                    ) : (
                      p.license
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </>
      )}
    </main>
  );
}
