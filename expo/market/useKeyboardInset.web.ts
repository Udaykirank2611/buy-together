import { useEffect, useState } from "react";

// Mobile browsers can shrink only the visual viewport when the keyboard opens.
// React Native Web's KeyboardAvoidingView does not move the footer in that case.
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    function measure() {
      if (!viewport) return;
      const covered = window.innerHeight - viewport.offsetTop - viewport.height;
      setInset(viewport.scale === 1 ? Math.max(0, Math.round(covered)) : 0);
    }
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, []);

  // Focus can precede the keyboard's resize event. After the footer moves,
  // reveal the field inside the form's own scroll view.
  useEffect(() => {
    if (!inset) return;
    let frame: number;
    function reveal() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
          field.scrollIntoView({ block: "center", inline: "nearest" });
        }
      });
    }
    reveal();
    document.addEventListener("focusin", reveal);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", reveal);
    };
  }, [inset]);
  return inset;
}
