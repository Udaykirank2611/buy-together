import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import { listingPhotos } from "../data/gallery";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type PointerEvent,
} from "react";
import { createPortal } from "react-dom";
import type { PhotoPreview } from "./ZoomImage";

type Point = { x: number; y: number };
const origin = { x: 0, y: 0 };
const initial = { ...origin, scale: 1 };
const maxZoom = 6;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (n: number, limit: number) => Math.max(-limit, Math.min(n, limit));

export default function PhotoViewer({
  src,
  alt,
  trigger,
  close,
}: ComponentProps<typeof PhotoPreview>) {
  const modal = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const [view, setView] = useState(initial);
  const [failed, setFailed] = useState(false);
  const images = listingPhotos(src.split("?photo=")[0]);
  const [index, setIndex] = useState(() => Math.max(0, images.indexOf(src)));
  function movePhoto(direction: number) {
    setIndex(i => (i + images.length + direction) % images.length);
    setFailed(false);
    setView(initial);
    pointers.current.clear();
  }

  // Zoom about the pointer or pinch midpoint, allowing drag only on axes that overflow.
  const adjust = useCallback((factor: number, from = origin, to = from) => {
    const area = stage.current;
    const image = photo.current;
    if (!area || !image) return;
    const { clientWidth: width, clientHeight: height } = area;
    const { naturalWidth: w, naturalHeight: h } = image;
    const fit = w && h ? Math.min(width / w, height / h) : 0;
    setView((previous) => {
      const scale = Math.min(maxZoom, Math.max(1, previous.scale * factor));
      if (scale === 1) return initial;
      const ratio = scale / previous.scale;
      return {
        scale,
        x: clamp(to.x + (previous.x - from.x) * ratio, Math.max(0, (w * fit * scale - width) / 2)),
        y: clamp(to.y + (previous.y - from.y) * ratio, Math.max(0, (h * fit * scale - height) / 2)),
      };
    });
  }, []);

  function point(event: { clientX: number; clientY: number }) {
    const rect = stage.current!.getBoundingClientRect();
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2,
    };
  }

  useEffect(() => {
    const dialog = modal.current!;
    const area = stage.current!;
    dialog.showModal();
    function wheel(event: WheelEvent) {
      event.preventDefault();
      adjust(Math.exp(-event.deltaY * 0.003), point(event));
    }
    const resize = () => adjust(1);
    area.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("resize", resize);
    return () => {
      area.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", resize);
      dialog.close();
      trigger.focus({ preventScroll: true });
    };
  }, [adjust, trigger]);

  function move(event: PointerEvent<HTMLDivElement>) {
    const contacts = pointers.current;
    const previous = contacts.get(event.pointerId);
    if (!previous) return;
    const current = point(event);
    contacts.set(event.pointerId, current);
    const other = [...contacts.values()].find((p) => p !== current);
    if (!other) return adjust(1, previous, current);
    const span = distance(previous, other);
    if (span > 0) {
      adjust(distance(current, other) / span, midpoint(previous, other), midpoint(current, other));
    }
  }

  return createPortal(
    <dialog
      className="bt-photo-viewer"
      ref={modal}
      aria-label="Image viewer"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        switch (event.key) {
          case "Escape":
            close();
            break;
          case "+":
          case "=":
            adjust(1.5);
            break;
          case "-":
            adjust(1 / 1.5);
            break;
          case "0":
            setView(initial);
            break;
          case "ArrowLeft":
            adjust(1, { x: -64, y: 0 }, origin);
            break;
          case "ArrowRight":
            adjust(1, { x: 64, y: 0 }, origin);
            break;
          case "ArrowUp":
            adjust(1, { x: 0, y: -64 }, origin);
            break;
          case "ArrowDown":
            adjust(1, { x: 0, y: 64 }, origin);
            break;
          default:
            return;
        }
        event.preventDefault();
      }}
    >
      <header>
        <strong>{alt}</strong>
        {images.length > 1 && <>
          <button type="button" aria-label="Previous photo" onClick={() => movePhoto(-1)}><ChevronLeft /></button>
          <span aria-live="polite">{index + 1}/{images.length}</span>
          <button type="button" aria-label="Next photo" onClick={() => movePhoto(1)}><ChevronRight /></button>
        </>}
        <button type="button" aria-label="Close image" onClick={close}>
          <X />
        </button>
      </header>
      <div
        className="bt-photo-stage"
        data-zoomed={view.scale > 1}
        ref={stage}
        onPointerDown={(event) => {
          if (event.button !== 0 || pointers.current.size >= 2) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, point(event));
        }}
        onPointerMove={move}
        onLostPointerCapture={(event) => pointers.current.delete(event.pointerId)}
        onDoubleClick={(event) => (view.scale > 1 ? setView(initial) : adjust(2, point(event)))}
      >
        {failed ? (
          <p role="status">This image is unavailable.</p>
        ) : (
          <img
            ref={photo}
            src={images[index] ?? src}
            alt={alt}
            draggable={false}
            onError={() => setFailed(true)}
            style={{
              transform: "translate(" + view.x + "px," + view.y + "px) scale(" + view.scale + ")",
            }}
          />
        )}
      </div>
      <footer>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={failed || view.scale <= 1}
          onClick={() => adjust(1 / 1.5)}
        >
          <Minus />
        </button>
        <button
          type="button"
          aria-label="Reset zoom"
          title="Reset zoom"
          disabled={failed}
          onClick={() => setView(initial)}
        >
          <span aria-live="polite">{Math.round(view.scale * 100)}%</span>
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={failed || view.scale >= maxZoom}
          onClick={() => adjust(1.5)}
        >
          <Plus />
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
