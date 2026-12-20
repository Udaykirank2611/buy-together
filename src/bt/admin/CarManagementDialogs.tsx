import { useEffect, useState, type FormEvent } from "react";
import { ZoomImage } from "../components/ZoomImage";
import { editCar, loadCarInterests, type CarInterest } from "@/bt/data/carManagement";
import { carEditLimits } from "@/bt/data/carFields";
import { upload } from "@/bt/data/uploads";
import type { Group } from "../data/types";
import { Dialog } from "./Dialogs";

const textFields = [
  ["title", "Car title"],
  ["brand", "Brand"],
  ["variant", "Variant"],
  ["fuel", "Fuel"],
  ["transmission", "Transmission"],
  ["city", "City"],
  ["area", "Area"],
] as const;

export function CarEditor({
  group,
  onCancel,
  onSaved,
}: {
  group: Group;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [image, setImage] = useState<string | undefined>();
  const [uploading, setUploading] = useState(false);

  async function pickImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPEG, PNG or WebP image under 5 MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      setImage(await upload(file, "listing-images"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "").trim();
    setSaving(true);
    setError("");
    try {
      await editCar(group.id, {
        title: value("title"),
        brand: value("brand"),
        city: value("city"),
        budget: Number(value("budget")),
        targetDiscount: Number(value("targetDiscount")),
        variant: value("variant"),
        fuel: value("fuel"),
        transmission: value("transmission"),
        area: value("area"),
        description: value("description"),
        ...(image ? { image } : {}),
      });
      onSaved();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save the car details. Try again.",
      );
      setSaving(false);
    }
  }

  return (
    <Dialog
      title="Edit car details"
      close={() => {
        if (!saving) onCancel();
      }}
    >
      <form onSubmit={save} aria-busy={saving}>
        <div className="ad-form ad-car-edit-fields">
          <label className="ad-wide">
            Car photo
            {(image || group.image) && (
              <ZoomImage
                src={image || group.image}
                alt="Car"
                style={{ width: 160, height: 100, objectFit: "cover", borderRadius: 8, display: "block" }}
              />
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={saving || uploading}
              onChange={(e) => void pickImage(e.target.files?.[0])}
            />
            <small>{uploading ? "Checking photo…" : "JPEG, PNG or WebP. Maximum 5 MB."}</small>
          </label>
          {textFields.map(([key, label]) => (
            <label key={key} className={key === "title" ? "ad-wide" : undefined}>
              {label}
              <input
                name={key}
                defaultValue={group[key] ?? ""}
                maxLength={carEditLimits[key]}
                required={key === "title" || key === "brand" || key === "city"}
                disabled={saving}
              />
            </label>
          ))}
          <label>
            Budget per buyer (₹)
            <input
              name="budget"
              type="number"
              step="any"
              min="0"
              max={carEditLimits.budget}
              required
              defaultValue={group.budget ?? ""}
              disabled={saving}
            />
          </label>
          <label>
            Target discount per buyer (₹)
            <input
              name="targetDiscount"
              type="number"
              step="any"
              min="0"
              max={carEditLimits.budget}
              defaultValue={group.targetDiscount ?? 0}
              disabled={saving}
            />
          </label>
          <label className="ad-wide">
            Description
            <textarea
              name="description"
              maxLength={carEditLimits.description}
              rows={3}
              defaultValue={group.description ?? ""}
              disabled={saving}
            />
          </label>
        </div>
        {error && (
          <p className="ad-error" role="alert">
            {error}
          </p>
        )}
        <div className="ad-dialog-actions">
          <button type="button" className="ad-btn" disabled={saving} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="ad-btn ad-primary" disabled={saving || uploading}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function VehicleInterests({ group, onBack }: { group: Group; onBack: () => void }) {
  const [buyers, setBuyers] = useState<CarInterest[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setBuyers(null);
    setError("");
    loadCarInterests(group.id).then(
      (rows) => {
        if (active) setBuyers(rows.filter((buyer) => buyer.userId !== group.ownerId));
      },
      (cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load interested buyers.");
      },
    );
    return () => {
      active = false;
    };
  }, [group.id, group.ownerId, group.joined, attempt]);

  return (
    <Dialog title="Interested buyers" close={onBack}>
      <p>{group.title}</p>
      {error ? (
        <>
          <p className="ad-error" role="alert">
            {error}
          </p>
          <button type="button" className="ad-btn" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </>
      ) : !buyers ? (
        <p role="status">Loading interested buyers…</p>
      ) : buyers.length === 0 ? (
        <p role="status">No buyers have registered interest yet.</p>
      ) : (
        <table className="ad-car-buyers">
          <caption>
            {buyers.length} {buyers.length === 1 ? "buyer" : "buyers"}
          </caption>
          <thead>
            <tr>
              <th scope="col">Buyer</th>
              <th scope="col">Phone number</th>
            </tr>
          </thead>
          <tbody>
            {buyers.map((buyer) => (
              <tr key={buyer.userId}>
                <th scope="row">
                  {buyer.name || "Marketplace member"}
                  {buyer.city && <small>{buyer.city}</small>}
                </th>
                <td>
                  {buyer.phone && /^\+[1-9]\d{7,14}$/.test(buyer.phone) ? (
                    <a href={`tel:${buyer.phone}`}>{buyer.phone}</a>
                  ) : (
                    buyer.phone || "Not provided"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="ad-dialog-actions">
        <button type="button" className="ad-btn" onClick={onBack}>
          Back to {group.category === "Cars" ? "car" : "group"} details
        </button>
      </div>
    </Dialog>
  );
}
