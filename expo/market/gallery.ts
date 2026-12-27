export const photoPrefix = "/api/public/media/listing-images/";
export const maxPhotos = 6;

// Public vehicle galleries use a normal cover URL. Only sibling filenames go
// in the fragment so old clients and plain image tags still load the cover.
const id = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
const vehicleFile = new RegExp("^" + id + "\\.(?:jpeg|webp|png)$");
const vehicleURL = new RegExp("^https://[a-z0-9-]+\\.supabase\\.co/storage/v1/object/public/vehicle-images/(" + id + ")/([^/]+)$");

export function isVehiclePhoto(url: string, owner?: string) {
  const match = vehicleURL.exec(url);
  return !!match && (!owner || match[1] === owner) && vehicleFile.test(match[2]);
}

const publicCover = new RegExp("^" + photoPrefix + id + "/" + id + "\\.(?:jpeg|webp|png)$");

// Only optimize published covers. The local media route still authorizes the
// original before Vercel can read it. Signed URLs never enter the optimizer.
export function adThumbnail(image: string, origin: string, override?: string) {
  const host = (override || origin).replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(host) || (!override && !host.endsWith(".vercel.app"))) return;
  const cover = image.split("#", 1)[0];
  if (!publicCover.test(cover) &&
      !(cover.startsWith("https://vvehwbwmcorsudyscmri.supabase.co/") && isVehiclePhoto(cover))) return;
  return host + "/_vercel/image?url=" + encodeURIComponent(cover) + "&w=640&q=75";
}

export function vehicleCover(photos: string[]) {
  const cover = photos[0];
  if (!cover) return "";
  const folder = cover.slice(0, cover.lastIndexOf("/") + 1);
  if (photos.length > maxPhotos || new Set(photos).size !== photos.length ||
      photos.some(url => !url.startsWith(folder) || !isVehiclePhoto(url))) {
    throw new Error("Remove the existing photos and upload your vehicle photos again.");
  }
  return photos.length === 1 ? cover : cover + "#photos=" + photos.slice(1).map(url => url.slice(folder.length)).join(",");
}

// Mirrors the website's galleryCover format. Older listings remain single images.
export function listingPhotos(image: string) {
  if (!image) return [];
  const [cover, more] = image.split("#photos=");
  if (more && isVehiclePhoto(cover)) {
    const names = more.split(",");
    const folder = cover.slice(0, cover.lastIndexOf("/") + 1);
    if (names.length < maxPhotos && names.every(name => vehicleFile.test(name))) {
      return [...new Set([cover, ...names.map(name => folder + name)])];
    }
    return [cover];
  }
  const size = image.startsWith(photoPrefix)
    ? Number(image.match(/\/ad6a11e([2-6])-[0-9a-f-]{27}\.(?:jpeg|png|webp)$/)?.[1] ?? 1)
    : 1;
  return Array.from({ length: size }, (_, i) => i ? image + "?photo=" + i : image);
}
