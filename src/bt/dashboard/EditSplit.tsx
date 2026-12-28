import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";
import { api, categories, cities, useMarket, type Offer } from "../data";
import { canPostCategory } from "../data/groupCategories";
import { offerPiecePrice, pieceOfferTerms, splitOfferTypes } from "../data/offerPieces";
import { canEditSplit, hasSplitChanges, type SplitEdit } from "../data/splitEdit";
import { lookupPublicArea } from "../services/geocoding";
import { Busy, Dialog, Field, useNotice } from "./ui";

function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

type Original = { offer: Offer; ownerPieces: number };

export function EditSplit({ offer }: { offer: Offer }) {
  const market = useMarket();
  const [original, setOriginal] = useState<Original>();
  if (!canEditSplit(offer, market.user?.id)) return null;
  function open() {
    // Keep the snapshot the owner actually saw, even during a background refresh.
    const owner = market.offerMembers.find(
      (m) => m.offerId === offer.id && m.userId === offer.ownerId,
    );
    setOriginal({ offer, ownerPieces: owner?.pieces ?? offer.quantity / offer.capacity });
  }
  return (
    <>
      <button type="button" className="bt-text" aria-haspopup="dialog" onClick={open}>
        <Pencil size={15} /> Edit split offer
      </button>
      {original && (
        <EditDialog {...original} admin={market.isAdmin} close={() => setOriginal(undefined)} />
      )}
    </>
  );
}

function EditDialog({
  offer,
  ownerPieces,
  admin,
  close,
}: Original & { admin: boolean; close: () => void }) {
  const notify = useNotice();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const expiry = localDate(new Date(offer.expiresAt));
  const expired = Date.parse(offer.expiresAt) <= Date.now();
  const price = offerPiecePrice(offer);
  const locked = offer.joined > 1;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    try {
      const originalPrice = Number(value("originalPrice"));
      const pricePerPiece = Number(value("pricePerPiece"));
      const quantity = locked ? offer.quantity : Number(value("quantity"));
      const pieces = locked ? ownerPieces : Number(value("ownerPieces"));
      const terms = pieceOfferTerms(originalPrice, pricePerPiece, quantity, pieces);
      const city = value("city");
      const area = value("area");
      const point =
        city === offer.city && area === offer.area ? offer : await lookupPublicArea(city, area);
      const input: SplitEdit = {
        id: offer.id,
        title: value("title"),
        brand: value("brand"),
        category: value("category"),
        description: value("description"),
        store: value("store"),
        city,
        area,
        meetingArea: value("meetingArea"),
        lat: point?.lat ?? null,
        lng: point?.lng ?? null,
        offerType: value("offerType"),
        originalPrice,
        quantity,
        ownerPieces: pieces,
        capacity: quantity === offer.quantity ? offer.capacity : quantity,
        minParticipants: offer.minParticipants,
        // Avoid rounding an older bundle total or changing the exact expiry time on unrelated edits.
        totalPrice:
          pricePerPiece === price && quantity === offer.quantity
            ? offer.totalPrice
            : terms.totalPrice,
        expiresAt:
          value("expiresAt") === expiry && Date.parse(offer.expiresAt) > Date.now()
            ? offer.expiresAt
            : new Date(value("expiresAt") + "T23:59:59").toISOString(),
      };
      if (!hasSplitChanges(offer, ownerPieces, input)) {
        close();
        return;
      }
      await api.editSplit(input, offer.updatedAt);
      close();
      notify("Split offer updated");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this split. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Edit split offer"
      close={() => {
        if (!busy) close();
      }}
    >
      <form className="bt-split-edit" onSubmit={save}>
        <p>Current buyers will be notified when you save changes. Your photos stay the same.</p>
        {expired && (
          <p className="bt-info">
            This offer expired on {expiry}. Choose a new expiry to publish your changes.
          </p>
        )}
        <fieldset disabled={busy}>
          <legend>Product</legend>
          <div className="bt-formgrid">
            <Field label="Product name">
              <input autoFocus required name="title" defaultValue={offer.title} maxLength={180} />
            </Field>
            <Field label="Brand">
              <input name="brand" defaultValue={offer.brand} maxLength={100} />
            </Field>
            <Field label="Category">
              <select name="category" defaultValue={offer.category} required>
                {categories
                  .filter((c) => canPostCategory(c, admin))
                  .map((c) => (
                    <option key={c}>{c}</option>
                  ))}
              </select>
            </Field>
            <Field label="Offer type">
              <select name="offerType" defaultValue={offer.offerType} required>
                {[...new Set([...splitOfferTypes, offer.offerType])].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Offer description">
            <textarea
              name="description"
              defaultValue={offer.description}
              required
              minLength={5}
              maxLength={2000}
              rows={3}
            />
          </Field>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Offer terms</legend>
          <div className="bt-formgrid">
            <Field label="Original unit price (₹)">
              <input
                type="number"
                name="originalPrice"
                min="0.01"
                step="0.01"
                required
                defaultValue={offer.originalPrice}
              />
            </Field>
            <Field label="Split price per piece (₹)">
              <input
                type="number"
                name="pricePerPiece"
                min="0.01"
                step="0.01"
                required
                defaultValue={price}
              />
            </Field>
            <Field label="Total pieces">
              <input
                type="number"
                name="quantity"
                min={Math.max(2, offer.minParticipants)}
                max={1000}
                required
                readOnly={locked}
                defaultValue={offer.quantity}
              />
            </Field>
            <Field label="Your pieces">
              <input
                type="number"
                name="ownerPieces"
                min={1}
                max={1000}
                required
                readOnly={locked}
                defaultValue={ownerPieces}
              />
            </Field>
          </div>
          {locked && <small>Piece counts are locked to protect existing reservations.</small>}
          <Field label="Offer expiry">
            <input
              type="date"
              name="expiresAt"
              min={localDate(new Date())}
              required
              defaultValue={expired ? "" : expiry}
            />
          </Field>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Where to meet</legend>
          <div className="bt-formgrid">
            <Field label="Store name">
              <input name="store" defaultValue={offer.store} required maxLength={180} />
            </Field>
            <Field label="City">
              <input
                name="city"
                defaultValue={offer.city}
                required
                maxLength={100}
                list="bt-edit-cities"
              />
              <datalist id="bt-edit-cities">
                {cities.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </datalist>
            </Field>
            <Field label="Store locality">
              <input name="area" defaultValue={offer.area} required maxLength={100} />
            </Field>
            <Field label="Preferred meeting area">
              <input name="meetingArea" defaultValue={offer.meetingArea} maxLength={180} />
            </Field>
          </div>
        </fieldset>
        <footer>
          {error && (
            <div className="bt-error" role="alert">
              {error}
            </div>
          )}
          <div className="bt-row">
            <button type="button" className="bt-btn" disabled={busy} onClick={close}>
              Cancel
            </button>
            <button type="submit" className="bt-btn bt-primary" disabled={busy}>
              <Busy busy={busy}>Save changes</Busy>
            </button>
          </div>
        </footer>
      </form>
    </Dialog>
  );
}
