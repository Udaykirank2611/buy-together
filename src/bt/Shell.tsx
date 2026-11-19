import { Component, Suspense, useEffect, type PropsWithChildren } from "react";
import { MotionConfig } from "framer-motion";
import { useLocation } from "./router";

class ErrorBoundary extends Component<PropsWithChildren, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="bt-status-page">
        <h1>We couldn’t open this page.</h1>
        <p>Reload to try again.</p>
        <button className="bt-btn" onClick={() => location.reload()}>
          Reload page
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

export function Loading() {
  return (
    <div className="bt-loading" aria-label="Loading page" role="status">
      <i />
      <i />
      <i />
    </div>
  );
}

export function Shell({ children }: PropsWithChildren) {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname, hash]);
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </ErrorBoundary>
    </MotionConfig>
  );
}
