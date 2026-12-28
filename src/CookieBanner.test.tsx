import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CookieBanner } from "./CookieBanner.js";

const policy = "https://scouttech.example/legal/cookies";

function renderBanner(props: Partial<Parameters<typeof CookieBanner>[0]> = {}) {
  const onSubmit = vi.fn();
  render(<CookieBanner policyHref={policy} onSubmit={onSubmit} {...props} />);
  return { onSubmit };
}

describe("CookieBanner first view", () => {
  it("shows the approved title, paragraph, policy link and three buttons", () => {
    renderBanner();
    expect(screen.getByRole("heading", { name: "Cookies en ScoutTech." })).toBeInTheDocument();
    expect(
      screen.getByText(/Usamos cookies necesarias para iniciar sesión y recordar tus preferencias\. Si lo aceptas, también medimos el uso con Plausible, alojado por nosotros\. No usamos publicidad\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Política de cookies" })).toHaveAttribute("href", policy);
    expect(screen.getByRole("button", { name: "Aceptar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configurar" })).toBeInTheDocument();
  });

  it("has no marketing category and no close button", () => {
    renderBanner();
    expect(screen.queryByText(/marketing|publicidad personalizada/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /cerrar/i })).toBeNull();
  });

  it("accept sends technical and analysis on", async () => {
    const { onSubmit } = renderBanner();
    await userEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onSubmit).toHaveBeenCalledWith({ technical: true, analysis: true });
  });

  it("reject sends analysis off", async () => {
    const { onSubmit } = renderBanner();
    await userEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    expect(onSubmit).toHaveBeenCalledWith({ technical: true, analysis: false });
  });

  it("accept and reject have the same size class", () => {
    renderBanner();
    expect(screen.getByRole("button", { name: "Aceptar" }).className).toBe(
      screen.getByRole("button", { name: "Rechazar" }).className,
    );
  });
});

describe("CookieBanner settings view", () => {
  it("opens from Configurar with necessary always on and analytics off by default", async () => {
    const { onSubmit } = renderBanner();
    await userEvent.click(screen.getByRole("button", { name: "Configurar" }));
    const necessary = screen.getByRole("switch", { name: /Necesarias/ });
    const analytics = screen.getByRole("switch", { name: /Analíticas/ });
    expect(necessary).toHaveAttribute("aria-checked", "true");
    expect(necessary).toHaveAttribute("aria-disabled", "true");
    expect(analytics).toHaveAttribute("aria-checked", "false");
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ technical: true, analysis: false });
  });

  it("opens directly in settings when openInSettings is set", () => {
    renderBanner({ openInSettings: true });
    expect(screen.getByRole("switch", { name: /Analíticas/ })).toBeInTheDocument();
  });

  it("saves analytics on when the visitor turns it on", async () => {
    const { onSubmit } = renderBanner({ openInSettings: true });
    await userEvent.click(screen.getByRole("switch", { name: /Analíticas/ }));
    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ technical: true, analysis: true });
  });

  it("Volver returns to the first view", async () => {
    renderBanner({ openInSettings: true });
    await userEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(screen.getByRole("button", { name: "Aceptar" })).toBeInTheDocument();
  });

  it("reopens with the saved analytics choice", async () => {
    renderBanner({ saved: { analysis: true }, openInSettings: true });
    expect(screen.getByRole("switch", { name: /Analíticas/ })).toHaveAttribute("aria-checked", "true");
  });
});

describe("CookieBanner focus and keyboard", () => {
  it("moves focus into the banner on mount", () => {
    renderBanner();
    expect(screen.getByRole("region")).toHaveFocus();
  });

  it("returns focus to the element focused before it opened", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Configurar cookies";
    document.body.appendChild(trigger);
    trigger.focus();
    const { unmount } = render(<CookieBanner policyHref={policy} onSubmit={vi.fn()} openInSettings />);
    expect(screen.getByRole("region")).toHaveFocus();
    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it("buttons are reachable with the keyboard", async () => {
    renderBanner();
    const region = screen.getByRole("region");
    expect(within(region).getAllByRole("button")).toHaveLength(3);
    await userEvent.tab();
    expect(screen.getByRole("link", { name: "Política de cookies" })).toHaveFocus();
  });
});
