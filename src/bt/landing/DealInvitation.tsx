import { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  Copy,
  MailOpen,
  MessageCircle,
  PiggyBank,
  Tag,
  Users,
  Wallet,
} from "lucide-react";
import Brand from "../components/Brand";
import { money, type calculateSavings } from "../data/domain";
import type { exactShares } from "./split";

type Deal = {
  originalPaise: number;
  quantity: number;
  offer: number;
  participants: number;
  savings: ReturnType<typeof calculateSavings>;
  shares: ReturnType<typeof exactShares>;
};

export default function DealInvitation({
  originalPaise,
  quantity,
  offer,
  participants,
  savings,
  shares,
}: Deal) {
  const heading =
    savings.totalSavings > 0 ? "Let's buy together & save together!" : "Let's split this purchase!";
  const intro = `I found a deal on Dealationship for ${quantity} ${quantity === 1 ? "item" : "items"}.`;
  const callToAction = "Interested? Let's grab this deal!";
  const rows = [
    { icon: Banknote, emoji: "💰", label: "Original price", value: money(originalPaise / 100) },
    { icon: Tag, emoji: "🔥", label: "Deal price", value: money(offer || 0) },
    { icon: Users, emoji: "👥", label: "Participants", value: String(participants) },
  ];

  if (shares.higherCount) {
    // Match each payment to its actual saving, including the leftover paise.
    const share = (count: number, payment: number) => {
      const saved = (originalPaise / participants - Math.round(payment * 100)) / 100;
      return {
        icon: Wallet,
        emoji: "💳",
        label: count === 1 ? "1 person" : count + " people",
        value: `Pay ${money(payment)}, save ${money(saved)}${count > 1 ? " each" : ""}`,
      };
    };
    rows.push(share(shares.lowerCount, shares.lower), share(shares.higherCount, shares.higher), {
      icon: PiggyBank,
      emoji: "🎉",
      label: "Group savings",
      value: money(savings.totalSavings) + " (" + savings.percentage + "%)",
    });
  } else {
    rows.push(
      {
        icon: Wallet,
        emoji: "💳",
        label: "Your contribution",
        value: money(savings.paymentPerParticipant),
      },
      {
        icon: PiggyBank,
        emoji: "🎉",
        label: "Your savings",
        value: money(savings.savingsPerParticipant) + " (" + savings.percentage + "%)",
      },
    );
  }

  // The preview, WhatsApp draft and clipboard all use the same live values.
  const message = [
    "🛍️ " + heading,
    intro,
    "",
    ...rows.map(({ emoji, label, value }) => `${emoji} ${label}: ${value}`),
    "",
    callToAction,
    "",
    "Powered by Dealationship.",
  ].join("\n");

  return (
    <>
      <div className="bt-invite-cover">
        <span className="bt-home-kicker">
          <MailOpen size={16} aria-hidden />
          Invite preview
        </span>
        <h3>{heading}</h3>
        <p>
          {intro} {callToAction}
        </p>
        <div className="bt-invite-brand">
          Powered by <Brand light />
        </div>
      </div>
      <div className="bt-invite-body">
        <dl>
          {rows.map(({ icon: Icon, label, value }, index) => (
            <div key={index}>
              <dt>
                <Icon size={17} aria-hidden />
                {label}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <ShareActions key={message} message={message} />
      </div>
    </>
  );
}

function ShareActions({ message }: { message: string }) {
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "manual">("idle");
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 3500);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(message);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <div className="bt-invite-actions">
        <a
          className="bt-btn bt-whatsapp"
          href={"https://wa.me/?text=" + encodeURIComponent(message)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle aria-hidden />
          Share on WhatsApp
        </a>
        <button
          type="button"
          className="bt-btn outline"
          onClick={copy}
          disabled={status === "copying"}
        >
          <Copy aria-hidden />
          Copy Invitation
        </button>
      </div>
      <div role="status" className="bt-invite-feedback">
        {status === "copied" && (
          <>
            <CheckCircle2 size={16} aria-hidden />
            Invitation copied successfully!
          </>
        )}
        {status === "manual" && "Clipboard unavailable. Select and copy the invitation below."}
      </div>
      {status === "manual" && (
        <textarea
          aria-label="Invitation text"
          readOnly
          rows={6}
          value={message}
          onFocus={(event) => event.target.select()}
        />
      )}
    </>
  );
}
