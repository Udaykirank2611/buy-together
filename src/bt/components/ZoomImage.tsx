import { lazy, Suspense, useState, type ComponentProps } from "react";
import { adThumbnail } from "../../../expo/market/gallery";
import "./photo-viewer.css";

const Viewer = lazy(() => import("./PhotoViewer"));

type Preview = {
  src: string;
  alt: string;
  close: () => void;
  trigger: HTMLElement;
};

export function PhotoPreview(props: Preview) {
  return (
    <Suspense fallback={null}>
      <Viewer {...props} />
    </Suspense>
  );
}

// Keep the original image element for responsive sources and the existing card layouts.
export function ZoomImage({
  src,
  fullSize,
  thumbnail,
  alt,
  ...props
}: ComponentProps<"img"> & { alt: string; fullSize?: string; thumbnail?: boolean }) {
  const [trigger, setTrigger] = useState<HTMLImageElement | null>(null);
  const [failedThumbnail, setFailedThumbnail] = useState<string>();
  if (!src) return null;
  const preview = thumbnail && failedThumbnail !== src && typeof window !== "undefined"
    ? adThumbnail(src, window.location.origin, import.meta.env.VITE_THUMBNAIL_ORIGIN)
    : undefined;

  return (
    <>
      <img
        {...props}
        src={preview ?? src}
        onError={preview ? () => setFailedThumbnail(src) : props.onError}
        alt={alt}
        role="button"
        aria-label={"Expand photo of " + alt}
        aria-haspopup="dialog"
        tabIndex={0}
        data-zoom-image=""
        onClick={(event) => {
          // A photo inside an upload label must not reopen the file chooser.
          event.preventDefault();
          event.stopPropagation();
          setTrigger(event.currentTarget);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.currentTarget.click();
        }}
      />
      {trigger && (
        <PhotoPreview
          src={fullSize || src}
          alt={alt}
          trigger={trigger}
          close={() => setTrigger(null)}
        />
      )}
    </>
  );
}
