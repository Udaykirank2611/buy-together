import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { ZoomImage } from "./ZoomImage";

// jsdom does not implement the native dialog top layer.
const dialog = HTMLDialogElement.prototype;
const methods = { showModal: dialog.showModal, close: dialog.close };
beforeAll(() => {
  dialog.showModal = function () {
    this.open = true;
  };
  dialog.close = function () {
    this.open = false;
  };
});
afterAll(() => {
  Object.assign(dialog, methods);
});

it("requests a lightweight ad cover, keeps the original for zoom and retries it on optimizer failure", async () => {
  vi.stubEnv("VITE_THUMBNAIL_ORIGIN", "https://market.vercel.app");
  try {
    const src = "/api/public/media/listing-images/2134093d-daeb-40ea-86b2-062a4e45c36a/ad6a11e3-daeb-40ea-86b2-062a4e45c36a.jpeg";
    const failed = vi.fn();
    render(<ZoomImage thumbnail src={src} alt="Bicycle" onError={failed} />);
    const card = screen.getByRole("button", { name: "Expand photo of Bicycle" });
    expect(card).toHaveAttribute("src", "https://market.vercel.app/_vercel/image?url=" + encodeURIComponent(src) + "&w=640&q=75");
    fireEvent.click(card);
    const viewer = await screen.findByRole("dialog");
    expect(within(viewer).getByRole("img")).toHaveAttribute("src", src);
    fireEvent.click(within(viewer).getByRole("button", { name: "Close image" }));
    fireEvent.error(card);
    expect(card).toHaveAttribute("src", src);
    expect(failed).not.toHaveBeenCalled();
    fireEvent.error(card);
    expect(failed).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("opens the full-size photo without activating the upload control, and restores focus", async () => {
  const chooseFile = vi.fn();
  render(
    <label>
      <ZoomImage src="/thumb.jpg" fullSize="/photo.jpg" alt="Sneakers" />
      <input type="file" onClick={chooseFile} />
    </label>,
  );
  const thumbnail = screen.getByRole("button", { name: "Expand photo of Sneakers" });
  fireEvent.click(thumbnail);
  const viewer = await screen.findByRole("dialog", { name: "Image viewer" });
  expect(within(viewer).getByRole("img")).toHaveAttribute("src", "/photo.jpg");
  const zoom = within(viewer).getByRole("button", { name: "Zoom in" });
  fireEvent.click(zoom);
  expect(viewer).toHaveTextContent("150%");
  fireEvent.click(within(viewer).getByRole("button", { name: "Reset zoom" }));
  expect(viewer).toHaveTextContent("100%");
  fireEvent.keyDown(viewer, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(chooseFile).not.toHaveBeenCalled();
  expect(thumbnail).toHaveFocus();
});

it("supports keyboard activation, wheel and keyboard zoom and panning within image bounds", async () => {
  render(<ZoomImage src="/watch.jpg" alt="Watch" />);
  fireEvent.keyDown(screen.getByRole("button", { name: "Expand photo of Watch" }), {
    key: "Enter",
  });
  const viewer = await screen.findByRole("dialog");
  const image = within(viewer).getByRole("img");
  const area = image.parentElement!;
  Object.defineProperties(area, { clientWidth: { value: 400 }, clientHeight: { value: 400 } });
  Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 400 } });
  fireEvent.wheel(area, { deltaY: -100 });
  expect(viewer).toHaveTextContent("135%");
  fireEvent.keyDown(viewer, { key: "0" });
  fireEvent.keyDown(viewer, { key: "+" });
  for (let i = 0; i < 3; i++) fireEvent.keyDown(viewer, { key: "ArrowRight" });
  fireEvent.keyDown(viewer, { key: "ArrowDown" });
  expect(image.style.transform).toBe("translate(-100px,0px) scale(1.5)");
  fireEvent.click(within(viewer).getByRole("button", { name: "Close image" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("pinches around two touch points and keeps dragging with one finger after release", async () => {
  render(<ZoomImage src="/lamp.jpg" alt="Lamp" />);
  fireEvent.click(screen.getByRole("button", { name: "Expand photo of Lamp" }));
  const viewer = await screen.findByRole("dialog");
  const image = within(viewer).getByRole("img");
  const area = image.parentElement!;
  area.setPointerCapture = vi.fn();
  Object.defineProperties(area, { clientWidth: { value: 400 }, clientHeight: { value: 400 } });
  Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 400 } });
  // jsdom lacks PointerEvent. Give each mouse event a distinct contact ID.
  function contact(type: string, pointerId: number, clientX: number) {
    const event = new MouseEvent(type, { bubbles: true, clientX });
    Object.defineProperty(event, "pointerId", { value: pointerId });
    fireEvent(area, event);
  }
  contact("pointerdown", 1, -50);
  contact("pointerdown", 2, 50);
  contact("pointermove", 2, 150);
  expect(image.style.transform).toBe("translate(50px,0px) scale(2)");
  contact("lostpointercapture", 1, -50);
  contact("pointermove", 2, 120);
  expect(image.style.transform).toBe("translate(20px,0px) scale(2)");
});
