import { Bell, ChevronDown, LogOut, Menu, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { ButtonLink } from "./ButtonLink.js";
import { ProductMark, productNames, type Product } from "./ProductMark.js";
import { ShellLink, type ShellLinkDef } from "./ShellLink.js";
import { ThemeToggle } from "./ThemeToggle.js";
import { cx } from "./cx.js";

export type AppHeaderNavItem = ShellLinkDef & {
  /** Only in the header menu, never in the bar. */
  secondary?: boolean;
};

/** Product sidebar drawer. The product owns the drawer; the header only renders the button. */
export type AppHeaderMenu = {
  onOpen: () => void;
  /** Breakpoint from which the button is hidden (the sidebar shows). Default "md". */
  hideFrom?: "md" | "lg";
  /** id of the element the button controls. */
  controls?: string;
  /** Whether the product drawer is open. Default false. */
  expanded?: boolean;
  /** Value for data-tour, so a guided tour can point at the button. */
  tourTarget?: string;
};

export type AppHeaderAccountItem = {
  label: string;
  icon?: ReactNode;
  testId?: string;
} & (
  | { onSelect: () => void; to?: never; href?: never }
  | { to: string; onSelect?: never; href?: never }
  | { href: string; onSelect?: never; to?: never }
);

export type AppHeaderAccount = {
  /** Full name. Shown in the trigger from `xl` and in the panel. */
  name: string;
  /** Role or email, shown under the name in the panel. */
  detail?: string;
  /** Free block between the name and the items, e.g. a heading and a link. */
  extra?: ReactNode;
  items: AppHeaderAccountItem[];
  /** Called by the "Cerrar sesión" button, always the last entry in the panel. */
  onSignOut: () => void | Promise<void>;
  /** Value for data-tour on the account trigger. */
  tourTarget?: string;
};

export type AppHeaderPrimaryAction = {
  label: string;
  to: string;
  /** Icon shown at every width. Below `md` the label is kept as accessible name only. */
  icon: ReactNode;
};

export type AppHeaderLabels = {
  openMenu?: string;
  closeMenu?: string;
  search?: string;
  closeSearch?: string;
  mainNav?: string;
  mobileNav?: string;
  signOut?: string;
  accountMenuOf?: (name: string) => string;
  brandHome?: (name: string) => string;
};

export type AppHeaderBaseProps = {
  product: Product;
  /** Route of the brand link. Default "/". */
  brandHref?: string;
  /** Line under the product name. Default "by ScoutTech" for every product. null hides it. */
  tagline?: ReactNode;
  /** Organisation switcher or similar, placed next to the brand. */
  context?: ReactNode;
  /** Search form. Rendered once in the DOM; below `md` it opens as a row under the bar. */
  search?: ReactNode;
  primaryAction?: AppHeaderPrimaryAction;
  /** Icon buttons, e.g. a search dialog trigger or help. */
  actions?: ReactNode;
  /** Notification bell or similar, placed just before the account button. */
  notifications?: ReactNode;
  /** Account button and panel. Without it no account button is drawn (session loading). */
  account?: AppHeaderAccount;
  /** Renders the ThemeToggle in the bar from `md`, and in the account panel below it. Default true. */
  themeToggle?: boolean;
  /** Keeps the bar at the top while scrolling. Default true. */
  sticky?: boolean;
  labels?: AppHeaderLabels;
  className?: string;
};

export type AppHeaderProps = AppHeaderBaseProps &
  (
    | { menu?: AppHeaderMenu; nav?: undefined }
    | { nav?: AppHeaderNavItem[]; menu?: undefined }
  );

const defaultLabels = {
  openMenu: "Abrir menú",
  closeMenu: "Cerrar menú",
  search: "Buscar",
  closeSearch: "Cerrar búsqueda",
  mainNav: "Principal",
  mobileNav: "Principal móvil",
  signOut: "Cerrar sesión",
  accountMenuOf: (name: string) => `Menú de ${name}`,
  brandHome: (name: string) => `${name}, inicio`,
};

const iconButtonClassName = cx(
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control text-ui-on-surface-muted transition-colors",
  "hover:bg-ui-surface-hover hover:text-ui-on-surface",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus",
);

const panelItemClassName = cx(
  "flex w-full items-center gap-3 rounded-ui-control px-2 py-2 text-left text-sm text-ui-on-surface transition-colors",
  "hover:bg-ui-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus",
);

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase();
}

/**
 * Signed-in app header shared by every ScoutTech product. One bar, 64 px high, same brand block
 * and account menu everywhere. The product fills the slots; it does not restyle the bar.
 */
export function AppHeader(props: AppHeaderProps) {
  const {
    product,
    brandHref = "/",
    tagline,
    context,
    search,
    primaryAction,
    actions,
    notifications,
    account,
    themeToggle = true,
    sticky = true,
    labels,
    className,
  } = props;
  const menu = props.menu;
  const nav = props.nav;
  const text = { ...defaultLabels, ...labels };
  const name = productNames[product];
  const shownTagline = tagline === undefined ? "by ScoutTech" : tagline;
  const hasSecondary = nav?.some((item) => item.secondary) ?? false;

  const [accountOpen, setAccountOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const navTriggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const accountId = useId();
  const navId = useId();
  const searchId = useId();
  const location = useLocation();

  // Any navigation, query or hash included, closes the menus.
  useEffect(() => {
    setAccountOpen(false);
    setNavOpen(false);
  }, [location.key]);

  // The search row only closes on a new page: a live search may rewrite the query while typing.
  useEffect(() => {
    setSearchOpen(false);
  }, [location.pathname]);

  // Focus the search input when the row opens below md.
  useEffect(() => {
    if (searchOpen) searchPanelRef.current?.querySelector("input")?.focus();
  }, [searchOpen]);

  // Outside click closes the open layer.
  useEffect(() => {
    if (!accountOpen && !navOpen && !searchOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (accountOpen && !accountRef.current?.contains(target)) setAccountOpen(false);
      if (navOpen && !navRef.current?.contains(target)) setNavOpen(false);
      if (searchOpen && !searchRef.current?.contains(target)) setSearchOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [accountOpen, navOpen, searchOpen]);

  // Only one layer open at a time.
  function toggleAccount() {
    setAccountOpen((open) => !open);
    setNavOpen(false);
    setSearchOpen(false);
  }
  function toggleNav() {
    setNavOpen((open) => !open);
    setAccountOpen(false);
    setSearchOpen(false);
  }
  function toggleSearch() {
    setSearchOpen((open) => !open);
    setAccountOpen(false);
    setNavOpen(false);
  }

  // Escape pressed inside the bar closes the open layer and returns focus to its button. A listener on the
  // element, not an onKeyDown prop: the header itself is not an interactive control.
  useEffect(() => {
    const header = headerRef.current;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (accountOpen) {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      } else if (navOpen) {
        setNavOpen(false);
        navTriggerRef.current?.focus();
      } else if (searchOpen) {
        setSearchOpen(false);
        searchTriggerRef.current?.focus();
      }
    }
    header?.addEventListener("keydown", onKeyDown);
    return () => header?.removeEventListener("keydown", onKeyDown);
  }, [accountOpen, navOpen, searchOpen]);

  function closeAccountAnd(action?: () => void) {
    return () => {
      setAccountOpen(false);
      action?.();
    };
  }

  const menuHidden = menu?.hideFrom === "lg" ? "lg:hidden" : "md:hidden";

  return (
    <header
      ref={headerRef}
      className={cx(
        "relative z-40 flex h-16 w-full shrink-0 items-center gap-2 border-b border-ui-outline bg-ui-surface px-3 text-ui-on-surface md:gap-3 md:px-6",
        sticky && "sticky top-0",
        className,
      )}
    >
      {menu && (
        <button
          type="button"
          onClick={menu.onOpen}
          aria-label={menu.expanded ? text.closeMenu : text.openMenu}
          aria-expanded={menu.expanded ?? false}
          aria-controls={menu.controls}
          data-tour={menu.tourTarget}
          className={cx(iconButtonClassName, menuHidden)}
        >
          {menu.expanded ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      )}

      {nav && (
        <div ref={navRef} className="contents">
          <button
            ref={navTriggerRef}
            type="button"
            onClick={toggleNav}
            aria-label={navOpen ? text.closeMenu : text.openMenu}
            aria-expanded={navOpen}
            aria-controls={navId}
            className={cx(iconButtonClassName, !hasSecondary && "xl:hidden")}
          >
            {navOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
          </button>
          {navOpen && (
            <nav
              id={navId}
              aria-label={text.mobileNav}
              className="absolute inset-x-0 top-full border-b border-ui-outline bg-ui-surface px-3 py-3 shadow-lg md:px-6"
            >
              <ul className="flex flex-col gap-1">
                {nav.map((item) => (
                  <li key={item.to}>
                    <ShellLink
                      link={item}
                      active
                      onNavigate={() => setNavOpen(false)}
                      className="block rounded-ui-control px-2 py-2 hover:bg-ui-surface-hover"
                    />
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      )}

      <Link
        to={brandHref}
        aria-label={text.brandHome(name)}
        className="flex min-w-0 shrink-0 items-center gap-3 rounded-ui-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-ui-control bg-ui-primary text-ui-on-primary">
          <ProductMark product={product} size={20} tone="inherit" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block whitespace-nowrap text-lg font-semibold">{name}</span>
          {shownTagline !== null && shownTagline !== false && (
            <span className="block whitespace-nowrap text-xs text-ui-on-surface-muted">{shownTagline}</span>
          )}
        </span>
      </Link>

      {context && <div className="min-w-0">{context}</div>}

      {nav && (
        <nav aria-label={text.mainNav} className="ms-2 hidden xl:block">
          <ul className="flex gap-6">
            {nav
              .filter((item) => !item.secondary)
              .map((item) => (
                <li key={item.to}>
                  <ShellLink link={item} active />
                </li>
              ))}
          </ul>
        </nav>
      )}

      <div className="ms-auto flex items-center gap-1 md:gap-2">
        {search && (
          <div ref={searchRef} className="contents">
            <button
              ref={searchTriggerRef}
              type="button"
              onClick={toggleSearch}
              aria-label={searchOpen ? text.closeSearch : text.search}
              aria-expanded={searchOpen}
              aria-controls={searchId}
              className={cx(iconButtonClassName, "md:hidden")}
            >
              <Search size={20} aria-hidden />
            </button>
            <div
              id={searchId}
              ref={searchPanelRef}
              className={cx(
                "md:block md:w-64 lg:w-80",
                searchOpen
                  ? "max-md:absolute max-md:inset-x-0 max-md:top-full max-md:border-b max-md:border-ui-outline max-md:bg-ui-surface max-md:p-3 max-md:shadow-lg"
                  : "max-md:hidden",
              )}
            >
              {search}
            </div>
          </div>
        )}

        {primaryAction && (
          <ButtonLink to={primaryAction.to} variant="primary" size="sm" className="shrink-0 gap-2">
            {primaryAction.icon}
            <span className="max-md:sr-only">{primaryAction.label}</span>
          </ButtonLink>
        )}

        {themeToggle && (
          // Wrapper: ThemeToggle sets its own display, which would beat a `hidden` passed to it.
          <div className="hidden md:flex">
            <ThemeToggle />
          </div>
        )}

        {actions}
        {notifications}

        {account && (
          <div ref={accountRef} className="relative">
            <button
              ref={accountTriggerRef}
              type="button"
              onClick={toggleAccount}
              aria-label={text.accountMenuOf(account.name)}
              aria-expanded={accountOpen}
              aria-controls={accountId}
              data-tour={account.tourTarget}
              className={cx(
                "flex h-10 items-center gap-2 rounded-full ps-1 pe-1 text-ui-on-surface transition-colors hover:bg-ui-surface-hover xl:pe-2",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus",
              )}
            >
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ui-primary text-xs font-semibold text-ui-on-primary"
              >
                {initialsOf(account.name)}
              </span>
              <span data-testid="user-name" className="hidden max-w-[8rem] truncate text-sm font-medium xl:inline">
                {account.name}
              </span>
              <ChevronDown size={16} aria-hidden className="hidden xl:block" />
            </button>

            {accountOpen && (
              <div
                id={accountId}
                data-testid="account-panel"
                className="absolute right-0 top-full z-40 mt-2 flex max-h-[calc(100vh-5rem)] w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 overflow-y-auto rounded-ui-card border border-ui-outline bg-ui-surface p-3 shadow-lg"
              >
                <div className="px-2 pb-1">
                  <p className="font-semibold">{account.name}</p>
                  {account.detail && <p className="break-all text-sm text-ui-on-surface-muted">{account.detail}</p>}
                </div>
                {account.extra}
                {themeToggle && (
                  <div className="px-2 py-1 md:hidden">
                    <ThemeToggle />
                  </div>
                )}
                {account.items.map((item) => {
                  const content = (
                    <>
                      {item.icon}
                      <span>{item.label}</span>
                    </>
                  );
                  if (item.to !== undefined) {
                    return (
                      <Link key={item.label} to={item.to} data-testid={item.testId} onClick={closeAccountAnd()} className={panelItemClassName}>
                        {content}
                      </Link>
                    );
                  }
                  if (item.href !== undefined) {
                    return (
                      <a key={item.label} href={item.href} data-testid={item.testId} onClick={closeAccountAnd()} className={panelItemClassName}>
                        {content}
                      </a>
                    );
                  }
                  return (
                    <button
                      key={item.label}
                      type="button"
                      data-testid={item.testId}
                      onClick={closeAccountAnd(item.onSelect)}
                      className={panelItemClassName}
                    >
                      {content}
                    </button>
                  );
                })}
                <hr className="my-1 border-ui-outline" />
                <button
                  type="button"
                  onClick={closeAccountAnd(() => void account.onSignOut())}
                  className={panelItemClassName}
                >
                  <LogOut size={18} aria-hidden />
                  <span>{text.signOut}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

export default AppHeader;
