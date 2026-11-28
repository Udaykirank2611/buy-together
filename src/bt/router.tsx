// Small adapter exposing the navigation helpers the Dealationship screens use,
// implemented on top of TanStack Router (the app's only router).
import {
  createContext,
  forwardRef,
  isValidElement,
  Children,
  useContext,
  useEffect,
  useMemo,
  type AnchorHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { useRouter, useRouterState } from "@tanstack/react-router";

type NavOpts = { replace?: boolean; state?: unknown };

export function useLocation() {
  const loc = useRouterState({ select: (s) => s.location });
  return useMemo(
    () => ({
      pathname: loc.pathname,
      search: loc.searchStr || "",
      hash: loc.hash ? "#" + loc.hash : "",
      state: null as unknown,
      key: loc.href,
    }),
    [loc.pathname, loc.searchStr, loc.hash, loc.href],
  );
}

const BaseCtx = createContext<{ base: string; params: Record<string, string> }>({
  base: "",
  params: {},
});

export function RouteBase({ base, children }: { base: string; children: ReactNode }) {
  return <BaseCtx.Provider value={{ base, params: {} }}>{children}</BaseCtx.Provider>;
}

function resolve(to: string, base: string, pathname: string) {
  if (to.startsWith("/") || /^[a-z]+:/i.test(to)) return to;
  if (to.startsWith("?") || to.startsWith("#")) return pathname + to;
  return (base || pathname).replace(/\/$/, "") + "/" + to;
}

export function useNavigate() {
  const router = useRouter();
  const { base } = useContext(BaseCtx);
  return (to: string | number, opts: NavOpts = {}) => {
    if (typeof to === "number") return window.history.go(to);
    const href = resolve(to, base, router.state.location.pathname);
    void router.navigate({ href, replace: opts.replace });
  };
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  replace?: boolean;
  state?: unknown;
};

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { to, replace, state: _s, onClick, target, ...rest },
  ref,
) {
  const navigate = useNavigate();
  const { base } = useContext(BaseCtx);
  const { pathname } = useLocation();
  const href = resolve(to, base, pathname);
  return (
    <a
      ref={ref}
      href={href}
      target={target}
      onClick={(e) => {
        onClick?.(e);
        if (
          e.defaultPrevented || e.button !== 0 || target === "_blank" ||
          e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || /^[a-z]+:/i.test(href)
        )
          return;
        if (href.startsWith("#")) return;
        e.preventDefault();
        navigate(href, { replace });
      }}
      {...rest}
    />
  );
});

type NavLinkProps = Omit<LinkProps, "className" | "children"> & {
  end?: boolean;
  className?: string | ((s: { isActive: boolean }) => string);
  children?: ReactNode | ((s: { isActive: boolean }) => ReactNode);
};

export function NavLink({ end, className, children, to, ...rest }: NavLinkProps) {
  const { pathname } = useLocation();
  const target = to.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  const current = pathname.replace(/\/$/, "") || "/";
  const isActive = end ? current === target : current === target || current.startsWith(target + "/");
  const cls = typeof className === "function" ? className({ isActive }) : [className, isActive ? "active" : ""].filter(Boolean).join(" ");
  return (
    <Link to={to} className={cls} aria-current={isActive ? "page" : undefined} {...rest}>
      {typeof children === "function" ? children({ isActive }) : children}
    </Link>
  );
}

export function Navigate({ to, replace }: { to: string; replace?: boolean }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to]);
  return null;
}

type ParamsInit = string | URLSearchParams | Record<string, string>;
export function useSearchParams(init?: ParamsInit) {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const params = useMemo(() => {
    const p = new URLSearchParams(search);
    if (init && !search) new URLSearchParams(init as never).forEach((v, k) => p.set(k, v));
    return p;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  const set = (
    next: ParamsInit | ((prev: URLSearchParams) => ParamsInit),
    opts: NavOpts = {},
  ) => {
    const value = typeof next === "function" ? next(new URLSearchParams(search)) : next;
    const qs = new URLSearchParams(value as never).toString();
    navigate(pathname + (qs ? "?" + qs : "") + hash, opts);
  };
  return [params, set] as const;
}

export function useParams<T extends Record<string, string> = Record<string, string>>() {
  return useContext(BaseCtx).params as Partial<T>;
}

type RouteProps = { path?: string; index?: boolean; element?: ReactNode };
export function Route(_: RouteProps): ReactElement | null {
  return null;
}

function match(pattern: string, rest: string): Record<string, string> | null {
  if (pattern === "*") return { "*": rest };
  const ps = pattern.split("/").filter(Boolean);
  const rs = rest.split("/").filter(Boolean);
  const params: Record<string, string> = {};
  for (let i = 0; i < ps.length; i++) {
    if (ps[i] === "*") {
      params["*"] = rs.slice(i).join("/");
      return params;
    }
    if (rs[i] === undefined) return null;
    if (ps[i].startsWith(":")) params[ps[i].slice(1)] = decodeURIComponent(rs[i]);
    else if (ps[i] !== rs[i]) return null;
  }
  return rs.length === ps.length ? params : null;
}

export function Routes({ children }: { children: ReactNode }) {
  const { base } = useContext(BaseCtx);
  const { pathname } = useLocation();
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  for (const child of Children.toArray(children)) {
    if (!isValidElement<RouteProps>(child)) continue;
    const { path, index, element } = child.props;
    const params = index ? (rest.replace(/\//g, "") === "" ? {} : null) : match((path || "").replace(/^\//, ""), rest);
    if (params) return <BaseCtx.Provider value={{ base, params }}>{element}</BaseCtx.Provider>;
  }
  return null;
}
