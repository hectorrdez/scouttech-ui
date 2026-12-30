import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppHeader, type AppHeaderAccount, type AppHeaderProps } from "./AppHeader.js";
import { matchMediaMock } from "./test/setup.js";
import { ThemeProvider } from "./theme.js";

const account: AppHeaderAccount = {
  name: "Ana Pérez López",
  detail: "ana@example.com",
  items: [
    { label: "Mi perfil", to: "/perfil", testId: "profile-link" },
    { label: "Ver tutorial", onSelect: vi.fn(), testId: "tutorial" },
    { label: "Ir a ScoutTech", href: "https://scouttech.example/", testId: "scouttech-link" },
  ],
  onSignOut: vi.fn(),
};

function renderHeader(props: Partial<AppHeaderProps> & { product?: AppHeaderProps["product"] } = {}, route = "/") {
  const merged = { product: "scoutlog", ...props } as AppHeaderProps;
  return render(
    <ThemeProvider storageKey="app-header-test">
      <MemoryRouter initialEntries={[route]}>
        <AppHeader {...merged} />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe("AppHeader brand block", () => {
  it.each([
    ["scouttech", "ScoutTech"],
    ["scoutgroup", "ScoutGroup"],
    ["scoutlog", "ScoutLog"],
    ["scoutpulse", "ScoutPulse"],
    ["scoutconnect", "ScoutConnect"],
    ["scoutmap", "ScoutMap"],
    ["scoutride", "ScoutRide"],
  ] as const)("renders the %s brand link with its name", (product, name) => {
    renderHeader({ product });
    expect(screen.getByRole("link", { name: `${name}, inicio` })).toHaveAttribute("href", "/");
    expect(screen.getByText(name, { selector: "span" })).toBeInTheDocument();
  });

  it("shows 'by ScoutTech' under the name by default, except for ScoutTech", () => {
    const { unmount } = renderHeader({ product: "scoutgroup" });
    expect(screen.getByText("by ScoutTech")).toBeInTheDocument();
    unmount();
    renderHeader({ product: "scouttech" });
    expect(screen.queryByText("by ScoutTech")).not.toBeInTheDocument();
  });

  it("hides the tagline when tagline is null and uses a custom tagline when given", () => {
    const { unmount } = renderHeader({ product: "scoutlog", tagline: null });
    expect(screen.queryByText("by ScoutTech")).not.toBeInTheDocument();
    unmount();
    renderHeader({ product: "scoutlog", tagline: "Beta" });
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("uses brandHref for the brand link", () => {
    renderHeader({ product: "scoutlog", brandHref: "/inicio" });
    expect(screen.getByRole("link", { name: "ScoutLog, inicio" })).toHaveAttribute("href", "/inicio");
  });
});

describe("AppHeader structure", () => {
  it("renders one banner landmark", () => {
    renderHeader({ product: "scoutgroup" });
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });

  it("renders context, primary action and actions slots", () => {
    renderHeader({
      product: "scoutlog",
      context: <span>Grupo Norte</span>,
      primaryAction: { label: "Crear actividad", to: "/create", icon: <span aria-hidden>+</span> },
      actions: <button type="button">Ayuda</button>,
    });
    expect(screen.getByText("Grupo Norte")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Crear actividad" })).toHaveAttribute("href", "/create");
    expect(screen.getByRole("button", { name: "Ayuda" })).toBeInTheDocument();
  });

  it("renders notifications before the account button", () => {
    renderHeader({
      product: "scoutmap",
      notifications: <button type="button">Notificaciones</button>,
      account,
    });
    const bell = screen.getByRole("button", { name: "Notificaciones" });
    const accountButton = screen.getByRole("button", { name: "Menú de Ana Pérez López" });
    expect(bell.compareDocumentPosition(accountButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("does not draw an account button without account", () => {
    renderHeader({ product: "scoutlog" });
    expect(screen.queryByRole("button", { name: /^Menú de/ })).not.toBeInTheDocument();
  });

  it("renders the search form once", () => {
    renderHeader({ product: "scoutlog", search: <input type="search" aria-label="Buscar actividades" /> });
    expect(screen.getAllByRole("searchbox", { name: "Buscar actividades" })).toHaveLength(1);
  });
});

describe("AppHeader menu and navigation", () => {
  it("calls menu.onOpen and reflects expanded and controls", async () => {
    const onOpen = vi.fn();
    renderHeader({ product: "scoutpulse", menu: { onOpen, hideFrom: "lg", controls: "app-sidebar", expanded: false, tourTarget: "menu-toggle" } });
    const button = screen.getByRole("button", { name: "Abrir menú" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("aria-controls", "app-sidebar");
    expect(button).toHaveAttribute("data-tour", "menu-toggle");
    await userEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shows Cerrar menú when the product drawer is expanded", () => {
    renderHeader({ product: "scoutgroup", menu: { onOpen: vi.fn(), expanded: true } });
    expect(screen.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true");
  });

  it("renders the bar nav as Principal with only main items", () => {
    renderHeader({
      product: "scoutmap",
      nav: [
        { label: "Mapa", to: "/mapa" },
        { label: "Cómo funciona", to: "/como", secondary: true },
      ],
    });
    const main = screen.getByRole("navigation", { name: "Principal" });
    expect(within(main).getByRole("link", { name: "Mapa" })).toBeInTheDocument();
    expect(within(main).queryByRole("link", { name: "Cómo funciona" })).not.toBeInTheDocument();
  });

  it("opens the header menu with every nav item and closes it on selection", async () => {
    renderHeader({
      product: "scoutmap",
      nav: [
        { label: "Mapa", to: "/mapa" },
        { label: "Cómo funciona", to: "/como", secondary: true },
      ],
    });
    expect(screen.queryByRole("navigation", { name: "Principal móvil" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú" }));
    const mobile = screen.getByRole("navigation", { name: "Principal móvil" });
    expect(within(mobile).getByRole("link", { name: "Cómo funciona" })).toBeInTheDocument();
    await userEvent.click(within(mobile).getByRole("link", { name: "Mapa" }));
    expect(screen.queryByRole("navigation", { name: "Principal móvil" })).not.toBeInTheDocument();
  });
});

describe("AppHeader account menu", () => {
  it("trigger has the accessible name, aria-expanded and aria-controls, and the panel is not in the DOM while closed", () => {
    renderHeader({ product: "scoutgroup", account });
    const trigger = screen.getByRole("button", { name: "Menú de Ana Pérez López" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls");
    expect(screen.getByTestId("user-name")).toHaveTextContent("Ana Pérez López");
    expect(screen.queryByTestId("account-panel")).not.toBeInTheDocument();
  });

  it("opens on click, shows entries and keeps sign out last as a button", async () => {
    const onSignOut = vi.fn();
    renderHeader({ product: "scoutgroup", account: { ...account, onSignOut } });
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    const panel = screen.getByTestId("account-panel");
    expect(within(panel).getByText("ana@example.com")).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: "Mi perfil" })).toHaveAttribute("href", "/perfil");
    expect(within(panel).getByRole("button", { name: "Ver tutorial" })).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /Ir a ScoutTech/ })).toHaveAttribute("href", "https://scouttech.example/");
    await userEvent.click(within(panel).getByRole("button", { name: "Cerrar sesión" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("account-panel")).not.toBeInTheDocument();
  });

  it("calls onSelect for button items and closes the panel", async () => {
    const onSelect = vi.fn();
    renderHeader({
      product: "scoutgroup",
      account: { ...account, items: [{ label: "Ver tutorial", onSelect, testId: "tutorial" }] },
    });
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    await userEvent.click(screen.getByTestId("tutorial"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("account-panel")).not.toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    renderHeader({ product: "scoutgroup", account });
    const trigger = screen.getByRole("button", { name: "Menú de Ana Pérez López" });
    await userEvent.click(trigger);
    expect(screen.getByTestId("account-panel")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByTestId("account-panel")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes on outside click", async () => {
    renderHeader({ product: "scoutgroup", account });
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    await userEvent.click(document.body);
    expect(screen.queryByTestId("account-panel")).not.toBeInTheDocument();
  });

  it("renders the extra block between name and items", async () => {
    renderHeader({
      product: "scoutgroup",
      account: { ...account, extra: <p>Gestiona tu cuenta en ScoutTech</p> },
    });
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    expect(screen.getByText("Gestiona tu cuenta en ScoutTech")).toBeInTheDocument();
  });

  it("keeps the theme toggle in the account panel and in the bar", async () => {
    matchMediaMock.setMatches(false);
    renderHeader({ product: "scoutgroup", account });
    expect(screen.getAllByRole("radiogroup")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    expect(screen.getAllByRole("radiogroup")).toHaveLength(2);
    expect(screen.getByTestId("account-panel")).toBeInTheDocument();
  });

  it("hides the theme toggle when themeToggle is false", () => {
    renderHeader({ product: "scoutgroup", themeToggle: false, account });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});

describe("AppHeader search row and one open layer", () => {
  it("opens the search row from the Buscar button and marks it expanded", async () => {
    renderHeader({ product: "scoutlog", search: <input type="search" aria-label="Buscar actividades" /> });
    const trigger = screen.getByRole("button", { name: "Buscar" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Cerrar búsqueda" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("searchbox", { name: "Buscar actividades" })).toHaveFocus();
  });

  it("closes the search row on Escape", async () => {
    renderHeader({ product: "scoutlog", search: <input type="search" aria-label="Buscar actividades" /> });
    await userEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Buscar" })).toHaveAttribute("aria-expanded", "false");
  });

  it("opening the account panel closes the header menu", async () => {
    renderHeader({
      product: "scoutmap",
      account,
      nav: [{ label: "Mapa", to: "/mapa" }, { label: "Soporte", to: "/soporte", secondary: true }],
    });
    await userEvent.click(screen.getByRole("button", { name: "Abrir menú" }));
    expect(screen.getByRole("navigation", { name: "Principal móvil" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Menú de Ana Pérez López" }));
    expect(screen.queryByRole("navigation", { name: "Principal móvil" })).not.toBeInTheDocument();
    expect(screen.getByTestId("account-panel")).toBeInTheDocument();
  });
});

describe("AppHeader props", () => {
  it("applies className and the sticky default", () => {
    renderHeader({ product: "scoutlog", className: "custom-class" });
    const header = screen.getByRole("banner");
    expect(header).toHaveClass("custom-class");
    expect(header).toHaveClass("sticky");
  });

  it("is not sticky when sticky is false", () => {
    renderHeader({ product: "scoutlog", sticky: false });
    expect(screen.getByRole("banner")).not.toHaveClass("sticky");
  });

  it("uses the 64 px bar height class", () => {
    renderHeader({ product: "scoutlog" });
    expect(screen.getByRole("banner")).toHaveClass("h-16");
  });
});
