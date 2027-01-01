import { CalendarDays, LayoutDashboard, Bell, ChevronDown, Mail, Search, Settings, Trash2, Plus, Users, Wallet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  AuthBrandHeader,
  Aside,
  Badge,
  DropdownFloating,
  EmptyState,
  NoLicensePage,
  SCOUTTECH_PATHS,
  scouttechUrl,
  startGuidedTour,
  LegalLayout,
  PublicFooter,
  PublicHeader,
  AppHeader,
  FileInput,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
  TabPanel,
  Tabs,
  Button,
  ButtonLink,
  ButtonToogle,
  Card,
  CookieBanner,
  CookieConsent,
  ProductMark,
  FieldError,
  Checkbox,
  Column,
  ColumnInverted,
  Input,
  Modal,
  Radio,
  RadioGroup,
  Row,
  RowInverted,
  Select,
  Textarea,
  StatCard,
  ThemeProvider,
  ThemeToggle,
  buttonClassName,
  useTheme,
  type ButtonSize,
  type ButtonVariant,
  type CardVariant,
  productNames,
  products,
  type BadgeTone,
  type CookieConsentValues,
  type ModalSize,
  type Product,
} from "../src/index.js";

import scoutgroupTheme from "../themes/scoutgroup.css?raw";
import scoutlogTheme from "../themes/scoutlog.css?raw";
import scoutpulseTheme from "../themes/scoutpulse.css?raw";
import scouttechTheme from "../themes/scouttech.css?raw";
import scoutmapTheme from "../themes/scoutmap.css?raw";
import scoutrideTheme from "../themes/scoutride.css?raw";
import scoutnetTheme from "../themes/scoutnet.css?raw";

const PALETTE_KEY = "scouttech-ui-demo-palette";
const THEME_KEY = "scouttech-ui-demo-theme";
const EMBED_KEY_PREFIX = "scouttech-ui-demo-embed-";
type Palette = "scoutgroup" | "scoutlog" | "scoutpulse" | "scouttech" | "scoutmap" | "scoutride" | "scoutnet";
const palettes: Palette[] = ["scoutgroup", "scoutlog", "scoutpulse", "scouttech", "scoutmap", "scoutride", "scoutnet"];
const paletteNames: Record<Palette, string> = {
  scoutgroup: "ScoutGroup",
  scoutlog: "ScoutLog",
  scoutpulse: "ScoutPulse",
  scouttech: "ScoutTech",
  scoutmap: "ScoutMap",
  scoutride: "ScoutRide",
  scoutnet: "ScoutNet",
};
const brandThemes: Record<Palette, string> = {
  scoutgroup: scoutgroupTheme,
  scoutlog: scoutlogTheme,
  scoutpulse: scoutpulseTheme,
  scouttech: scouttechTheme,
  scoutmap: scoutmapTheme,
  scoutride: scoutrideTheme,
  scoutnet: scoutnetTheme,
};
const isPalette = (value: string | null): value is Palette =>
  palettes.includes(value as Palette);

/** Writes the selected shipped brand theme into one <style> element (created once). */
function applyBrandTheme(palette: Palette) {
  let style = document.getElementById("demo-brand-theme") as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = "demo-brand-theme";
    document.head.appendChild(style);
  }
  style.textContent = brandThemes[palette];
}

/**
 * `?embed=1&demo=<brand>&theme=light|dark` is used by the compare view iframes. The embed
 * forces its mode through a per-brand/per-mode storage key, so it never reads or writes the
 * parent's palette or theme preference.
 */
type EmbedConfig = { palette: Palette; theme: "light" | "dark"; storageKey: string };
function readEmbedConfig(): EmbedConfig | null {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("embed") !== "1") return null;
    const demo = params.get("demo");
    const palette: Palette = isPalette(demo) ? demo : "scoutgroup";
    const theme = params.get("theme") === "dark" ? "dark" : "light";
    const storageKey = `${EMBED_KEY_PREFIX}${palette}-${theme}`;
    try {
      localStorage.setItem(storageKey, theme);
    } catch {
      // Storage blocked: the embed still renders with the forced mode.
    }
    return { palette, theme, storageKey };
  } catch {
    return null;
  }
}
const embedConfig = readEmbedConfig();

function readInitialPalette(): Palette {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("demo");
    if (isPalette(fromUrl)) return fromUrl;
    const stored = localStorage.getItem(PALETTE_KEY);
    if (isPalette(stored)) return stored;
  } catch {
    // Storage blocked: fall back to the default palette.
  }
  return "scoutgroup";
}

function Section({
  title,
  children,
  e2eText = false,
}: {
  title: string;
  children: ReactNode;
  /** Marks the section for the text contrast E2E check (data-e2e-text). */
  e2eText?: boolean;
}) {
  return (
    <section
      data-e2e-text={e2eText ? "" : undefined}
      className="flex flex-col gap-4 border-t border-ui-outline pt-6"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const variants: ButtonVariant[] = ["primary", "secondary", "outline", "ghost", "danger", "danger-soft"];
const sizes: ButtonSize[] = ["sm", "md"];
const cardVariants: CardVariant[] = ["elevated", "tonal", "outlined"];
const markSizes = [16, 24, 32, 64];
const loginProducts: Product[] = ["scouttech", "scoutgroup", "scoutlog", "scoutpulse", "scoutconnect", "scoutmap", "scoutride", "scoutnet"];
const publicNav = [
  { label: "Productos", to: "/productos" },
  { label: "Precios", to: "/precios" },
  { label: "Sobre nosotros", to: "/nosotros", secondary: true },
  { label: "ScoutTech", to: "https://scouttech.example/", external: true },
];

const cookieSections = [
  {
    key: "marketing",
    title: "Marketing",
    description:
      "Usamos cookies de marketing para mostrarte anuncios y contenidos adaptados a tus intereses, y para medir si esas campañas funcionan. Pueden compartir datos con socios publicitarios.",
  },
  {
    key: "analysis",
    title: "Análisis",
    description: "Nos ayudan a entender cómo se usa la aplicación para mejorarla.",
  },
  {
    key: "technical",
    title: "Técnicas",
    description: "Necesarias para iniciar sesión y recordar tus preferencias. No se pueden desactivar.",
    required: true,
  },
];

function ThemeState() {
  const { mode, resolved } = useTheme();
  return (
    <p className="text-sm text-ui-on-surface-muted">
      useTheme: mode={mode}, resolved={resolved}
    </p>
  );
}

function CompareView() {
  // One row per brand: light on the left, dark on the right (md and up).
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {palettes.flatMap((brand) =>
        (["light", "dark"] as const).map((mode) => (
          <iframe
            key={`${brand}-${mode}`}
            title={`${paletteNames[brand]} ${mode === "light" ? "claro" : "oscuro"}`}
            src={`?${new URLSearchParams({ embed: "1", demo: brand, theme: mode }).toString()}`}
            loading="lazy"
            className="h-[600px] w-full rounded-ui-card border border-ui-outline"
          />
        )),
      )}
    </div>
  );
}

const headerOptions = [
  ["banner", "Banner"],
  ["brand", "Marca propia"],
  ["session", "Sesión (Entrar + CTA)"],
  ["actions", "Acciones libres"],
  ["external", "Enlace externo"],
  ["secondary", "Enlace secundario"],
  ["themeToggle", "Selector de tema"],
  ["sticky", "Fija al hacer scroll"],
] as const;
type HeaderOption = (typeof headerOptions)[number][0];

/** One PublicHeader driven by toggles: the component arranges the content, it does not own it. */
function PublicHeaderPlayground() {
  const [product, setProduct] = useState<Product>("scoutgroup");
  const [on, setOn] = useState<Record<HeaderOption, boolean>>({
    banner: false,
    brand: false,
    session: true,
    actions: false,
    external: true,
    secondary: true,
    themeToggle: true,
    sticky: true,
  });
  const nav = [
    { label: "Productos", to: "/productos" },
    { label: "Planes y precios", to: "/planes" },
    ...(on.secondary ? [{ label: "Sobre nosotros", to: "/nosotros", secondary: true }] : []),
    ...(on.external ? [{ label: "ScoutTech", to: "https://scouttech.example/", external: true }] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <Select label="Producto" value={product} onChange={(event) => setProduct(event.target.value as Product)}>
          {products.map((item) => (
            <option key={item} value={item}>
              {productNames[item]}
            </option>
          ))}
        </Select>
        {headerOptions.map(([key, label]) => (
          <Checkbox
            key={key}
            label={label}
            checked={on[key]}
            onChange={(event) => setOn((prev) => ({ ...prev, [key]: event.target.checked }))}
          />
        ))}
      </div>
      <div data-testid="public-header-demo" className="flex flex-col">
        <PublicHeader
          product={product}
          nav={nav}
          banner={on.banner ? <span>{productNames[product]} forma parte del ecosistema ScoutTech.</span> : undefined}
          brand={
            on.brand ? (
              <span className="text-xl font-semibold">
                {productNames[product]} <span className="text-sm font-normal text-ui-on-surface-muted">by ScoutTech</span>
              </span>
            ) : undefined
          }
          session={on.session ? { login: { label: "Entrar", to: "/entrar" }, cta: { label: "Probar gratis", to: "/registro" } } : undefined}
          actions={
            on.actions ? (
              <ButtonLink to="/cuenta" variant="outline" size="sm">
                Ir a mi cuenta
              </ButtonLink>
            ) : undefined
          }
          themeToggle={on.themeToggle}
          sticky={on.sticky}
        />
      </div>
    </div>
  );
}

/** Aside variants: expanded, rail, active, disabled, badge, sections and the mobile drawer (simulated). */
const asideItems = [
  { label: "Inicio", to: "/", end: true, icon: <LayoutDashboard size={18} /> },
  { label: "Eventos", to: "/eventos", icon: <CalendarDays size={18} /> },
  { label: "Socios", to: "/socios", icon: <Users size={18} />, badge: <Badge tone="primary">12</Badge> },
  {
    label: "Cuotas",
    to: "/cuotas",
    icon: <Wallet size={18} />,
    disabled: true,
    disabledReason: "Disponible con el plan Pro",
  },
];
const asideSections = [
  {
    title: "Gestión",
    items: [
      { label: "Socios", to: "/socios", icon: <Users size={18} /> },
      { label: "Eventos", to: "/eventos", icon: <CalendarDays size={18} /> },
    ],
  },
  {
    title: "Finanzas",
    items: [{ label: "Cuotas", to: "/cuotas", icon: <Wallet size={18} />, disabled: true, disabledReason: "Plan Pro" }],
  },
];
const asideFooterItems = [{ label: "Ajustes", to: "/ajustes", icon: <Settings size={18} /> }];

/** Preview box: the Aside is static inside a fixed-height frame, not fixed over the page. */
const asidePreview = "relative transform-gpu h-80 overflow-hidden rounded-ui-card border border-ui-outline bg-ui-surface-tonal";

function AsideDemo() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(true);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ui-on-surface-muted">Expandida, con badge, item deshabilitado y "Inicio" activo</p>
          <div className={asidePreview}>
            <Aside
              className="!static !h-full"
              header={<span className="px-2 text-base font-semibold">Club Scout</span>}
              items={asideItems}
              footer={<span className="text-xs text-ui-on-surface-muted">Plan Pro</span>}
              footerItems={asideFooterItems}
              aria-label="Demo expandida"
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm text-ui-on-surface-muted">Controlada: colapsa a rail con iconos y title</p>
          <div className={asidePreview}>
            <Aside
              className="!static !h-full"
              items={asideItems}
              collapsed={collapsed}
              onToggle={setCollapsed}
              aria-label="Demo colapsable"
            />
          </div>
          <Button variant="outline" size="sm" className="self-start" onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? "Expandir (botón externo)" : "Colapsar (botón externo)"}
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-ui-on-surface-muted">Secciones con título</p>
        <div className={asidePreview}>
          <Aside className="!static !h-full" sections={asideSections} aria-label="Demo secciones" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-ui-on-surface-muted">
          Drawer móvil simulado. Solo bajo md: Escape, el fondo o navegar lo cierran. En escritorio siempre se ve.
        </p>
        <div className={asidePreview}>
          <Aside
            className="!absolute !inset-y-0 !left-0 !h-full"
            items={asideItems}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
            aria-label="Demo drawer"
          />
        </div>
        <Button variant="outline" size="sm" className="self-start" onClick={() => setMobileOpen(true)}>
          Abrir drawer
        </Button>
      </div>
    </div>
  );
}

const appHeaderInput = "h-10 w-full rounded-ui-control border border-ui-outline bg-ui-surface px-3 text-sm text-ui-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus";
const cxDemoSwitcher =
  "flex h-10 max-w-40 items-center gap-2 rounded-ui-control px-2 text-sm text-ui-on-surface hover:bg-ui-surface-hover lg:max-w-64 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus";
const appHeaderSearchButton =
  "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-ui-control text-sm text-ui-on-surface-muted hover:bg-ui-surface-hover sm:px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus";
const appHeaderIconButton =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-ui-control text-ui-on-surface-muted hover:bg-ui-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus";

/** One AppHeader per product with realistic content: long names, long organisation, moderator navigation. */
function appHeaderExamples(): Array<{ key: Palette; header: ReactNode }> {
  const noop = () => {};
  return [
    {
      key: "scouttech",
      header: (
        <AppHeader
          product="scouttech"
          sticky={false}
          menu={{ onOpen: noop, hideFrom: "md" }}
          context={
            <button type="button" className={cxDemoSwitcher}>
              <Users size={18} aria-hidden className="shrink-0" />
              <span className="truncate max-sm:sr-only">Grupo Scout San Jorge de Villa Nueva</span>
              <ChevronDown size={16} aria-hidden className="shrink-0" />
            </button>
          }
          account={{
            name: "María Fernández de la Cuesta",
            detail: "maria.fernandez@example.com",
            items: [
              { label: "Mi perfil", onSelect: noop, testId: "profile" },
              { label: "Seguridad y sesiones", onSelect: noop },
              { label: "Ver tutorial", onSelect: noop },
              { label: "Área interna", to: "/interna" },
            ],
            onSignOut: noop,
          }}
        />
      ),
    },
    {
      key: "scoutgroup",
      header: (
        <AppHeader
          product="scoutgroup"
          sticky={false}
          menu={{ onOpen: noop, hideFrom: "md" }}
          account={{
            name: "María Fernández de la Cuesta",
            detail: "Dirigente de unidad",
            extra: (
              <div className="px-2 text-sm">
                <p className="font-semibold">Gestiona tu cuenta en ScoutTech</p>
                <a className="underline" href="https://scouttech.example/cuenta">Ir a mi cuenta</a>
              </div>
            ),
            items: [{ label: "Ver tutorial", onSelect: noop }],
            onSignOut: noop,
          }}
        />
      ),
    },
    {
      key: "scoutlog",
      header: (
        <AppHeader
          product="scoutlog"
          sticky={false}
          menu={{ onOpen: noop, hideFrom: "md" }}
          search={<input type="search" aria-label="Buscar actividades" placeholder="Buscar actividades" className={appHeaderInput} />}
          primaryAction={{ label: "Crear actividad", to: "/create", icon: <Plus size={18} aria-hidden /> }}
          account={{
            name: "Javier Ruiz",
            detail: "Jefe de tropa",
            items: [
              { label: "Mi perfil", to: "/perfil" },
              { label: "Ver tutorial", onSelect: noop },
              { label: "Ayuda", to: "/support" },
            ],
            onSignOut: noop,
          }}
        />
      ),
    },
    {
      key: "scoutpulse",
      header: (
        <AppHeader
          product="scoutpulse"
          sticky={false}
          menu={{ onOpen: noop, hideFrom: "lg", controls: "app-sidebar", expanded: false, tourTarget: "menu-toggle" }}
          account={{
            name: "Lucía Martín Gómez",
            detail: "Administradora",
            items: [{ label: "Ir a mi perfil de ScoutTech", href: "https://scouttech.example/perfil" }],
            onSignOut: noop,
          }}
        />
      ),
    },
    {
      key: "scoutmap",
      header: (
        <AppHeader
          product="scoutmap"
          sticky={false}
          nav={[
            { label: "Mapa", to: "/mapa" },
            { label: "Mis propuestas", to: "/propuestas" },
            { label: "Favoritos", to: "/favoritos" },
            { label: "Moderación", to: "/moderacion" },
            { label: "Cómo funciona", to: "/como", secondary: true },
            { label: "Para grupos", to: "/grupos", secondary: true },
            { label: "Contribuir", to: "/contribuir", secondary: true },
            { label: "Soporte", to: "/soporte", secondary: true },
          ]}
          actions={
            <button type="button" className={appHeaderSearchButton}>
              <Search size={18} aria-hidden />
              <span className="max-sm:sr-only">Buscar en el mapa</span>
            </button>
          }
          notifications={
            <button type="button" aria-label="Notificaciones" className={appHeaderIconButton}>
              <Bell size={18} aria-hidden />
            </button>
          }
          account={{
            name: "Carlos Ortega",
            detail: "Moderador",
            items: [
              { label: "Mi perfil", to: "/perfil" },
              { label: "Ver tutorial", to: "/tutorial" },
            ],
            onSignOut: noop,
          }}
        />
      ),
    },
    {
      key: "scoutride",
      header: (
        <AppHeader
          product="scoutride"
          sticky={false}
          nav={[
            { label: "Campamentos", to: "/campamentos" },
            { label: "Vehículos", to: "/vehiculos" },
            { label: "Plazas", to: "/plazas" },
            { label: "Rutas", to: "/rutas" },
            { label: "Conductores", to: "/conductores" },
            { label: "Incidencias", to: "/incidencias" },
            { label: "Informes", to: "/informes" },
          ]}
          account={{ name: "Pablo Sánchez de la Torre Quintana", items: [], onSignOut: noop }}
        />
      ),
    },
    {
      key: "scoutnet",
      header: (
        <AppHeader
          product="scoutnet"
          sticky={false}
          nav={[
            { label: "Inicio", to: "/" },
            { label: "Descubrir", to: "/descubrir" },
            { label: "Grupos", to: "/grupos" },
            { label: "Notificaciones", to: "/notificaciones" },
            { label: "Guardados", to: "/guardados", secondary: true },
          ]}
          account={{ name: "Pablo Sánchez de la Torre Quintana", items: [], onSignOut: noop }}
        />
      ),
    },
  ];
}

/** The bar follows the viewport breakpoints, so it breaks out of the narrow demo column. */
function AppHeaderDemo() {
  return (
    <div className="flex flex-col gap-6">
      {appHeaderExamples().map(({ key, header }) => (
        <div
          key={key}
          data-testid={`app-header-demo-${key}`}
          className="-mx-4 max-[359px]:overflow-x-auto border-y border-ui-outline md:relative md:left-1/2 md:mx-0 md:w-[calc(100vw-2rem)] md:-translate-x-1/2"
        >
          {header}
        </div>
      ))}
    </div>
  );
}

/** `?appheader=<brand>&theme=light|dark`: one bar at full page width, as a product renders it. */
function AppHeaderPage({ product }: { product: Palette }) {
  useEffect(() => {
    document.documentElement.dataset.demo = product;
    applyBrandTheme(product);
  }, [product]);
  return (
    <div data-testid={`app-header-demo-${product}`} className="min-h-screen">
      {appHeaderExamples().find((example) => example.key === product)?.header}
      <main className="p-4 text-sm text-ui-on-surface-muted">Contenido de la página de {paletteNames[product]}.</main>
    </div>
  );
}

function readAppHeaderPage(): { product: Palette; theme: "light" | "dark"; storageKey: string } | null {
  const params = new URLSearchParams(window.location.search);
  const product = params.get("appheader");
  if (!isPalette(product)) return null;
  const theme = params.get("theme") === "dark" ? "dark" : "light";
  const storageKey = `${EMBED_KEY_PREFIX}appheader-${product}-${theme}`;
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // Storage blocked: the page still renders with the forced mode.
  }
  return { product, theme, storageKey };
}
const appHeaderPage = readAppHeaderPage();

function Demo() {
  const [palette, setPalette] = useState<Palette>(() => embedConfig?.palette ?? readInitialPalette());
  const [compare, setCompare] = useState(false);
  const [notify, setNotify] = useState(true);
  const [cookiesOpen, setCookiesOpen] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(false);
  const [bannerResult, setBannerResult] = useState<{ technical: true; analysis: boolean } | null>(null);
  const [modalSize, setModalSize] = useState<ModalSize | null>(null);
  const [tab, setTab] = useState("uno");
  const [cookieResult, setCookieResult] = useState<CookieConsentValues | null>(null);
  const [tourResult, setTourResult] = useState("");

  useEffect(() => {
    document.documentElement.dataset.demo = palette;
    applyBrandTheme(palette);
    if (embedConfig) return;
    try {
      localStorage.setItem(PALETTE_KEY, palette);
    } catch {
      // Not persisted, still usable.
    }
  }, [palette]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">scouttech-ui</h1>
          <p className="text-sm text-ui-on-surface-muted">Demo de controles y tokens</p>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-48">
            <Select
              label="Marca"
              value={palette}
              onChange={(event) => setPalette(event.target.value as Palette)}
            >
              {palettes.map((name) => (
                <option key={name} value={name}>
                  {paletteNames[name]}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" size="sm" onClick={() => setCompare((value) => !value)}>
            {compare ? "Volver" : "Comparar 4 marcas"}
          </Button>
          {!embedConfig && <ThemeToggle />}
        </div>
      </header>

      {compare ? (
        <CompareView />
      ) : (
        <>
      <p className="text-sm text-ui-on-surface-muted">
        Pulsa Tab para recorrer los controles y ver el foco visible.
      </p>

      <Section title="Button">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {variants.map((variant) =>
            sizes.map((size) => (
              <Button key={`${variant}-${size}`} variant={variant} size={size}>
                {variant} {size}
              </Button>
            )),
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button icon={<Plus size={16} aria-hidden="true" />}>Con icono</Button>
          <Button variant="outline" icon={<Mail size={16} aria-hidden="true" />}>
            Correo
          </Button>
          <Button variant="danger" icon={<Trash2 size={16} aria-hidden="true" />} size="sm">
            Eliminar
          </Button>
          <Button variant="danger-soft" icon={<Trash2 size={16} aria-hidden="true" />}>
            Eliminar suave
          </Button>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <div className="flex w-40 flex-col gap-2">
            <Button variant="outline">Etiqueta larga sin wrap</Button>
            <Button variant="outline" wrap>
              Etiqueta larga con wrap
            </Button>
            <ButtonLink to="/cuenta" variant="outline" wrap>
              Enlace largo con wrap
            </ButtonLink>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {variants.map((variant) => (
            <Button key={`${variant}-loading`} variant={variant} size="sm" loading>
              Cargando {variant}
            </Button>
          ))}
          {variants.map((variant) => (
            <Button key={`${variant}-disabled`} variant={variant} size="sm" disabled>
              Deshabilitado {variant}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button loading>Guardando md</Button>
          <Button disabled>Deshabilitado md</Button>
          <span className={buttonClassName({ variant: "secondary", size: "sm" })}>
            buttonClassName en span
          </span>
        </div>
      </Section>

      <Section title="ButtonLink">
        <div className="flex flex-wrap items-center gap-3">
          {variants.map((variant) =>
            sizes.map((size) => (
              <ButtonLink key={`${variant}-${size}`} to={`/${variant}`} variant={variant} size={size}>
                Enlace {variant} {size}
              </ButtonLink>
            )),
          )}
          <ButtonLink
            to="https://example.com"
            external
            target="_blank"
            variant="outline"
          >
            Enlace externo
          </ButtonLink>
        </div>
      </Section>

      <Section title="ButtonToogle">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <ButtonToogle
              value={notify}
              onChange={setNotify}
              aria-label="Notificaciones"
            />
            <span className="text-sm font-medium">Notificaciones {notify ? "activas" : "inactivas"}</span>
          </div>
          <div className="flex items-center gap-3">
            <ButtonToogle value={false} aria-label="Modo inactivo" />
            <span className="text-sm font-medium">Inactivo</span>
          </div>
          <div className="flex items-center gap-3">
            <ButtonToogle
              value
              cantInteract
              aria-label="Cookies técnicas"
            />
            <span className="text-sm font-medium">Cookies técnicas (obligatorias)</span>
          </div>
        </div>
      </Section>

      <Section title="Input">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Nombre" placeholder="Ana García" />
          <Input
            label="Correo electrónico"
            type="email"
            hint="Usaremos este correo para avisos."
          />
          <Input
            label="Teléfono"
            type="tel"
            error="Introduce un número válido"
            defaultValue="12345"
          />
          <Input
            label="Buscar"
            placeholder="Buscar grupo"
            icon={<Search size={18} aria-hidden="true" />}
          />
          <Input label="Deshabilitado" disabled defaultValue="Solo lectura" />
          <Input label="Obligatorio" required hint="Campo obligatorio" />
          <Input
            label="Con pista y error"
            hint="Mínimo 8 caracteres."
            error="Demasiado corta"
            defaultValue="abc"
          />
          <Input label="Nombre del grupo" mandatory />
          <Input label="Obligatorio con error" mandatory error="Completa este campo" />
          <Input label="Obligatorio y required" mandatory required />
          <Input
            label="Icono deshabilitado"
            disabled
            icon={<Search size={18} aria-hidden="true" />}
            defaultValue="Sin búsqueda"
          />
        </div>
      </Section>

      <Section title="Select">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Curso">
            <option value="">Elige un curso</option>
            <option value="1">Primero</option>
            <option value="2">Segundo</option>
          </Select>
          <Select label="Rama" hint="Selecciona la rama de la unidad.">
            <option value="lobatos">Lobatos</option>
            <option value="scouts">Scouts</option>
          </Select>
          <Select label="Sección" error="Selecciona una sección">
            <option value="">Sin elegir</option>
            <option value="a">A</option>
          </Select>
          <Select label="Deshabilitado" disabled>
            <option value="x">Solo lectura</option>
          </Select>
          <Select label="Obligatorio" required hint="Campo obligatorio">
            <option value="">Elige una opción</option>
            <option value="1">Uno</option>
          </Select>
          <Select label="Con pista y error" hint="Elige al menos una." error="Falta la selección">
            <option value="">Sin elegir</option>
          </Select>
          <Select label="Rama obligatoria" mandatory>
            <option value="lobatos">Lobatos</option>
            <option value="scouts">Scouts</option>
          </Select>
          <Select label="Rama obligatoria con error" mandatory error="Elige una rama">
            <option value="">Sin elegir</option>
          </Select>
        </div>
      </Section>

      <Section title="Textarea">
        <div className="grid gap-4 sm:grid-cols-2">
          <Textarea label="Observaciones" placeholder="Escribe aquí" />
          <Textarea label="Con pista" hint="Máximo 500 caracteres." />
          <Textarea label="Con error" error="Campo requerido" />
          <Textarea label="Deshabilitado" disabled defaultValue="Solo lectura" />
          <Textarea label="Obligatorio" required hint="Campo obligatorio" />
          <Textarea label="Obligatorio visual" mandatory />
          <Textarea label="Obligatorio con error" mandatory error="Completa este campo" />
        </div>
      </Section>

      <Section title="Checkbox">
        <div className="grid gap-4 sm:grid-cols-2">
          <Checkbox label="Acepto los términos" />
          <Checkbox label="Marcado" defaultChecked hint="Con pista" />
          <Checkbox label="Con error" error="Debes aceptar" />
          <Checkbox label="Deshabilitado" disabled />
          <Checkbox label="Deshabilitado marcado" disabled defaultChecked />
          <Checkbox label="Obligatorio" required />
          <Checkbox label="Obligatorio visual" mandatory />
          <Checkbox label="Obligatorio con error" mandatory error="Debes aceptar" />
        </div>
      </Section>

      <Section title="Radio">
        <div className="grid gap-4 sm:grid-cols-2">
          <RadioGroup label="Rama" hint="Elige una rama.">
            <Radio label="Lobatos" value="lobatos" defaultChecked />
            <Radio label="Scouts" value="scouts" />
          </RadioGroup>
          <RadioGroup label="Sección" error="Selecciona una sección">
            <Radio label="A" value="a" />
            <Radio label="B" value="b" />
          </RadioGroup>
          <RadioGroup label="Deshabilitado" disabled>
            <Radio label="Uno" value="1" defaultChecked />
            <Radio label="Dos" value="2" />
          </RadioGroup>
          <RadioGroup label="Obligatorio" required>
            <Radio label="Sí" value="si" />
            <Radio label="No" value="no" />
          </RadioGroup>
          <RadioGroup label="Obligatorio visual" mandatory>
            <Radio label="Sí" value="si" />
            <Radio label="No" value="no" />
          </RadioGroup>
          <RadioGroup label="Obligatorio con error" mandatory error="Elige una opción">
            <Radio label="Sí" value="si" />
            <Radio label="No" value="no" />
          </RadioGroup>
        </div>
      </Section>

      <Section title="Layout">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card variant="outlined">
            <p className="mb-2 text-sm font-medium">Row</p>
            <Row className="gap-2">
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">1</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">2</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">3</span>
            </Row>
          </Card>
          <Card variant="outlined">
            <p className="mb-2 text-sm font-medium">Column</p>
            <Column className="gap-2">
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">1</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">2</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">3</span>
            </Column>
          </Card>
          <Card variant="outlined">
            <p className="mb-2 text-sm font-medium">RowInverted</p>
            <RowInverted className="gap-2">
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">1</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">2</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">3</span>
            </RowInverted>
          </Card>
          <Card variant="outlined">
            <p className="mb-2 text-sm font-medium">ColumnInverted</p>
            <ColumnInverted className="gap-2">
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">1</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">2</span>
              <span className="rounded-ui-control bg-ui-surface-tonal px-3 py-1 text-sm text-ui-on-surface">3</span>
            </ColumnInverted>
          </Card>
        </div>
      </Section>

      <Section title="FieldError">
        <FieldError>Error suelto, fuera de un campo</FieldError>
      </Section>

      <Section title="Card" e2eText>
        <div className="grid gap-3 sm:grid-cols-3">
          {cardVariants.map((variant) => (
            <Card key={variant} variant={variant} className="flex flex-col gap-1">
              <h3 className="text-base font-semibold">Tarjeta {variant}</h3>
              <p className="text-sm text-ui-on-surface-muted">Contenedor estático.</p>
            </Card>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {cardVariants.map((variant) => (
            <Card key={`${variant}-interactive`} variant={variant} interactive className="flex flex-col gap-1">
              <h3 className="text-base font-semibold">Tarjeta {variant} interactiva</h3>
              <p className="text-sm text-ui-on-surface-muted">Sombra al pasar el ratón.</p>
            </Card>
          ))}
        </div>
      </Section>

      <Section title="StatCard" e2eText>
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard
            label="Licencias en uso"
            value="128"
            description="Actualizado hoy"
            delta="+4,2 % mes"
            icon={<Users size={20} />}
            footer="Ver detalle"
            footerMeta="ID 042"
            testId="stat-licences"
          />
          <StatCard label="Grupos activos" value="14" />
          <StatCard
            variant="tonal"
            label="Unidades"
            value="37"
            description="Incluye unidades inactivas"
          />
          <StatCard
            variant="outlined"
            label="Pendientes"
            value="6"
            footer="Revisar"
          />
        </div>
      </Section>

      <Section title="CookieConsent" e2eText>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setCookiesOpen(true)}>Configurar cookies</Button>
        </div>
        {cookiesOpen && (
          <CookieConsent
            title="Selecciona cómo tratamos tu información"
            description="Puedes aceptar todas las cookies, elegir cuáles quieres o rechazar las opcionales."
            sections={cookieSections}
            initial={{ marketing: true, analysis: true }}
            rejectOptionalLabel="Rechazar opcionales"
            moreInfo={
              <ButtonLink to="/cookies" variant="ghost" size="sm">
                Saber más
              </ButtonLink>
            }
            onSubmit={(values: CookieConsentValues) => {
              setCookiesOpen(false);
              setCookieResult(values);
            }}
          />
        )}
        {cookieResult && (
          <p data-testid="cookie-result" className="text-sm text-ui-on-surface-muted">
            Preferencias: {JSON.stringify(cookieResult)}
          </p>
        )}
      </Section>

      <Section title="CookieBanner">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setBannerOpen(true)}>Mostrar banner de cookies</Button>
        </div>
        {bannerOpen && (
          <CookieBanner
            policyHref="https://scouttech.example/legal/cookies"
            onSubmit={(choice) => {
              setBannerOpen(false);
              setBannerResult(choice);
            }}
          />
        )}
        {bannerResult && (
          <p className="text-sm text-ui-on-surface-muted">
            Elección: {JSON.stringify(bannerResult)}
          </p>
        )}
      </Section>

      <Section title="Modal" e2eText>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setModalSize("md")}>Abrir modal</Button>
          <Button variant="outline" onClick={() => setModalSize("sm")}>
            Modal pequeño
          </Button>
          <Button variant="outline" onClick={() => setModalSize("lg")}>
            Modal grande
          </Button>
        </div>
        {modalSize && (
          <Modal title="Modal de ejemplo" size={modalSize} onClose={() => setModalSize(null)}>
            <div className="flex flex-col gap-4">
              <p className="text-sm text-ui-on-surface-muted">
                Escape, clic fuera o la X cierran el modal. Tab queda atrapado dentro.
              </p>
              <Input label="Nombre" />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setModalSize(null)}>
                  Cancelar
                </Button>
                <Button onClick={() => setModalSize(null)}>Guardar</Button>
              </div>
            </div>
          </Modal>
        )}
      </Section>

      <Section title="Badge" e2eText>
        <div className="flex flex-wrap items-center gap-2">
          {(["neutral", "primary", "success", "warning", "danger", "info"] as BadgeTone[]).map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))}
          <Badge tone="custom" className="bg-ui-surface-tonal text-ui-on-surface">
            custom
          </Badge>
        </div>
      </Section>

      <Section title="Tabs" e2eText>
        <Tabs
          label="Secciones de ejemplo"
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "uno", label: "Uno" },
            { id: "dos", label: "Dos", badge: <Badge tone="primary">3</Badge> },
            { id: "tres", label: "Tres" },
          ]}
        />
        <TabPanel id={tab} className="mt-3 text-sm">
          Contenido de la pestaña {tab}
        </TabPanel>
      </Section>

      <Section title="Aside">
        <AsideDemo />
      </Section>

      <Section title="EmptyState" e2eText>
        <div className="grid gap-4 sm:grid-cols-2">
          <EmptyState
            title="Sin eventos"
            description="Crea el primero para empezar."
            action={<Button>Crear evento</Button>}
          />
          <EmptyState title="Sin resultados" />
        </div>
      </Section>

      <Section title="NoLicensePage" e2eText>
        <div className="grid gap-4 sm:grid-cols-2">
          {loginProducts.map((product) => (
            <NoLicensePage
              key={product}
              product={product}
              reason={product === "scoutpulse" ? "not_granted" : "no_license"}
              ctaHref={scouttechUrl("https://scouttech.es", SCOUTTECH_PATHS.profile)}
              as="div"
              className="min-h-0 rounded-ui-card border border-ui-outline-strong"
            />
          ))}
          <NoLicensePage
            product="scoutlog"
            title="Plan caducado"
            message="Renueva tu plan para seguir usando ScoutLog."
            ctaLabel="Ver planes"
            ctaHref={scouttechUrl("https://scouttech.es", SCOUTTECH_PATHS.products)}
            as="div"
            manageBy="Ana López"
            className="min-h-0 rounded-ui-card border border-ui-outline-strong"
          />
        </div>
      </Section>

      <Section title="Skeleton">
        <div className="flex flex-col gap-2">
          <Skeleton />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="size-12 rounded-full" />
        </div>
      </Section>

      <Section title="Table" e2eText>
        <Table title="Miembros" meta="3 filas" aria-label="Miembros de ejemplo">
          <THead>
            <TR>
              <TH>Nombre</TH>
              <TH>Sección</TH>
              <TH>Estado</TH>
            </TR>
          </THead>
          <TBody>
            <TR>
              <TD>Ana</TD>
              <TD>Castores</TD>
              <TD>
                <Badge tone="success">Activo</Badge>
              </TD>
            </TR>
            <TR selected>
              <TD>Luis (seleccionado)</TD>
              <TD>Manada</TD>
              <TD>
                <Badge tone="warning">Pendiente</Badge>
              </TD>
            </TR>
            <TR>
              <TD>Marta</TD>
              <TD>Tropa</TD>
              <TD>
                <Badge tone="danger">Baja</Badge>
              </TD>
            </TR>
          </TBody>
        </Table>
        <Table aria-label="Tabla sin cabecera">
          <TBody>
            <TR>
              <TD>Sin título ni meta</TD>
              <TD>Solo filas</TD>
            </TR>
          </TBody>
        </Table>
      </Section>

      <Section title="FileInput" e2eText>
        <div className="grid gap-4 sm:grid-cols-2">
          <FileInput label="Archivo" hint="PDF o imagen, máx. 5 MB" />
          <FileInput label="Archivo obligatorio" required />
          <FileInput label="Varios archivos" multiple />
          <FileInput label="Con error" error="Selecciona un archivo" />
          <FileInput label="Deshabilitado" disabled />
        </div>
      </Section>

      <Section title="DropdownFloating" e2eText>
        <div className="flex flex-wrap items-center gap-4">
          <DropdownFloating
            label="Acciones de ejemplo"
            items={[
              { label: "Editar", icon: <Mail size={16} aria-hidden />, description: "Cambiar los datos" },
              { label: "Actual", active: true, endIcon: <Badge tone="primary">activo</Badge> },
              { label: "Eliminar", icon: <Trash2 size={16} aria-hidden />, disabled: true },
            ]}
          >
            <Button variant="outline">Acciones</Button>
          </DropdownFloating>
        </div>
      </Section>

      <Section title="Marca y semánticos" e2eText>
        <div className="flex flex-wrap items-center gap-4">
          <span className="font-medium text-ui-primary-ink underline underline-offset-4">
            Enlace de marca
          </span>
          <span className="rounded-full bg-ui-primary-soft px-3 py-1 text-sm font-medium text-ui-primary-ink">
            Etiqueta de marca
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-ui-success">Éxito: los cambios se han guardado.</p>
          <p className="text-ui-warning">Atención: revisa los datos antes de continuar.</p>
          <p className="text-ui-info">Información: el aviso se envía mañana.</p>
          <p className="text-ui-danger">Error: no se pudo completar la acción.</p>
        </div>
      </Section>

      <Section title="Marcas de producto">
        <div className="flex flex-col gap-4">
          {products.map((product) => (
            <div key={product} className="flex flex-wrap items-end gap-6">
              <span className="w-28 text-sm font-medium">{productNames[product]}</span>
              {markSizes.map((size) => (
                <ProductMark key={size} product={product} size={size} title={`${productNames[product]} ${size}px`} />
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Cabecera de login" e2eText>
        <div className="grid gap-6 sm:grid-cols-2">
          {loginProducts.map((product) => (
            <Card key={product} variant="outlined" className="flex flex-col">
              <AuthBrandHeader
                product={product}
                accountInfoHref="/cuenta"
              />
            </Card>
          ))}
        </div>
      </Section>

      <Section title="PublicHeader" e2eText>
        <PublicHeaderPlayground />
      </Section>

      <Section title="AppHeader" e2eText>
        <AppHeaderDemo />
      </Section>

      <Section title="PublicFooter" e2eText>
        <div data-testid="public-footer-demo">
          <PublicFooter
            product="scoutpulse"
            description="Inteligencia de mercado para equipos de ventas."
            columns={[
              {
                title: "Producto",
                links: [
                  { label: "Funciones", to: "/productos" },
                  { label: "Precios", to: "/precios" },
                ],
              },
              {
                title: "Ayuda",
                links: [
                  { label: "Centro de ayuda", to: "https://scouttech.example/ayuda", external: true },
                  { label: "Contacto", to: "/contacto" },
                ],
              },
            ]}
            legalLinks={[
              { label: "Privacidad", to: "/legal/privacidad" },
              { label: "Cookies", to: "/legal/cookies" },
            ]}
          >
            <p className="text-xs text-ui-on-surface-muted">hola@scoutpulse.example</p>
          </PublicFooter>
        </div>
      </Section>

      <Section title="LegalLayout" e2eText>
        <div data-testid="legal-layout-demo" className="border border-ui-outline">
          <LegalLayout
            title="Política de privacidad"
            updated="Última actualización: 1 de octubre de 2026"
            links={[
              { label: "Privacidad", to: "/legal/privacidad" },
              { label: "Cookies", to: "/legal/cookies" },
              { label: "Términos", to: "/legal/terminos" },
            ]}
          >
            <h2>Datos que recogemos</h2>
            <p>
              Tratamos los datos que nos facilitas al crear tu cuenta y al usar el servicio. Consulta también la{" "}
              <a href="#legal-demo">política de cookies</a>.
            </p>
            <ul>
              <li>Datos de contacto y de facturación.</li>
              <li>Actividad dentro de la plataforma.</li>
            </ul>
          </LegalLayout>
        </div>
      </Section>

      <Section title="ThemeToggle">
        <div className="flex flex-wrap items-center gap-3">
          <ThemeToggle />
          <ThemeToggle
            labels={{ group: "Apariencia", light: "Claro", dark: "Oscuro", system: "Automático" }}
          />
          <ThemeState />
        </div>
      </Section>

      <Section title="Guided tour">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ui-on-surface-muted">
            Recorrido guiado sobre los elementos con data-tour. El tercer paso apunta a un destino que no existe y se omite.
          </p>
          <nav className="flex flex-wrap gap-2" aria-label="Demo de recorrido">
            <Button type="button" variant="secondary" size="sm" data-tour="tour-menu">
              Menú
            </Button>
            <Button type="button" variant="secondary" size="sm" data-tour="tour-cards">
              Tarjetas
            </Button>
            <Button type="button" variant="secondary" size="sm" data-tour="tour-help">
              Ayuda
            </Button>
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                void startGuidedTour({
                  key: "demo",
                  version: 1,
                  steps: [
                    { target: "tour-menu", title: "Menú", body: "Aquí están las secciones principales." },
                    { target: "tour-cards", title: "Tarjetas", body: "Tus datos se muestran en tarjetas." },
                    { target: "tour-help", title: "Ayuda", body: "Pide ayuda en cualquier momento." },
                    { target: "tour-missing", title: "Inexistente", body: "Este paso no se muestra." },
                  ],
                  onFinished: () => setTourResult("Recorrido terminado"),
                  onSkipped: () => setTourResult("Recorrido omitido"),
                }).then((result) => {
                  setTourResult(result.started ? `Recorrido iniciado (${result.steps} pasos)` : `No inicia: ${result.reason}`);
                });
              }}
            >
              Iniciar recorrido
            </Button>
            <p data-testid="tour-result" className="text-sm text-ui-on-surface-muted">
              {tourResult}
            </p>
          </div>
        </div>
      </Section>
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <MemoryRouter>
      <ThemeProvider
        storageKey={appHeaderPage?.storageKey ?? embedConfig?.storageKey ?? THEME_KEY}
        defaultMode={appHeaderPage?.theme ?? embedConfig?.theme ?? "system"}
      >
        {appHeaderPage ? (
          <AppHeaderPage product={appHeaderPage.product} />
        ) : (
          <main>
            <Demo />
          </main>
        )}
      </ThemeProvider>
    </MemoryRouter>
  );
}
