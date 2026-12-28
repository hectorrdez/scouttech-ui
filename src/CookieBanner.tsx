import { useEffect, useId, useRef, useState } from "react";
import { Button } from "./Button.js";
import { ButtonToogle } from "./ButtonToogle.js";
import { Card } from "./Card.js";
import { cx } from "./cx.js";
import type { CookieConsentChoice } from "./consentCookie.js";

export type CookieBannerProps = {
  /** Address of the central cookie policy in ScoutTech (SCOUTTECH_PATHS.cookies, absolute or relative). */
  policyHref: string;
  /** Saved choice, used to set the switches in the settings view. */
  saved?: { analysis: boolean } | null;
  /** Called with the choice. Persistence is the app's job: use writeCookieConsent or the app's own store. */
  onSubmit: (choice: CookieConsentChoice) => void;
  /** Opens directly in the settings view (e.g. "Configurar cookies" in the footer). */
  openInSettings?: boolean;
  className?: string;
};

type View = "first" | "settings";

/**
 * Cookie banner shared by every ScoutTech app. Not a full-screen block: it stays at the bottom,
 * the page can be read, and nothing optional loads until the visitor answers. Closing it is not an answer.
 * Focus moves into the banner on mount and returns to the element that was focused before.
 */
export function CookieBanner({
  policyHref,
  saved,
  onSubmit,
  openInSettings = false,
  className,
}: CookieBannerProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(openInSettings ? "settings" : "first");
  const [analysis, setAnalysis] = useState<boolean>(saved?.analysis ?? false);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    containerRef.current?.focus();
    return () => {
      if (previous && previous.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    containerRef.current?.focus();
  }, [view]);

  return (
    <Card
      ref={containerRef}
      role="region"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={cx(
        "fixed inset-x-3 bottom-3 z-50 mx-auto flex max-h-[70vh] max-w-lg flex-col gap-4 overflow-y-auto shadow-ui-card-hover outline-none",
        className,
      )}
    >
      {view === "first" ? (
        <>
          <h2 id={titleId} className="text-lg font-semibold break-words">
            Cookies en ScoutTech.
          </h2>
          <p className="text-sm text-ui-on-surface-muted break-words">
            Usamos cookies necesarias para iniciar sesión y recordar tus preferencias. Si lo aceptas,
            también medimos el uso con Plausible, alojado por nosotros. No usamos publicidad.{" "}
            <a href={policyHref} className="underline underline-offset-2">
              Política de cookies
            </a>
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-w-32"
              onClick={() => onSubmit({ technical: true, analysis: true })}
            >
              Aceptar
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="min-w-32"
              onClick={() => onSubmit({ technical: true, analysis: false })}
            >
              Rechazar
            </Button>
            <Button type="button" variant="ghost" onClick={() => setView("settings")}>
              Configurar
            </Button>
          </div>
        </>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit({ technical: true, analysis });
          }}
        >
          <h2 id={titleId} className="text-lg font-semibold break-words">
            Configurar cookies
          </h2>
          <ul className="flex flex-col divide-y divide-ui-outline">
            <CookieRow
              title="Necesarias"
              description="Sesión y preferencias."
              required
            />
            <CookieRow
              title="Analíticas"
              description="Ayudan a saber qué partes se usan."
              value={analysis}
              onChange={setAnalysis}
            />
          </ul>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setView("first")}>
              Volver
            </Button>
            <Button type="submit" variant="secondary">
              Guardar
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

type CookieRowProps = {
  title: string;
  description: string;
  required?: boolean;
  value?: boolean;
  onChange?: (value: boolean) => void;
};

function CookieRow({ title, description, required = false, value = false, onChange }: CookieRowProps) {
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descId = `${baseId}-desc`;
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 flex-1">
        <h3 id={titleId} className="text-base font-semibold break-words">
          {title}
          {required && <span className="ml-2 text-xs font-normal italic text-ui-on-surface-muted">(siempre activas)</span>}
        </h3>
        <p id={descId} className="text-sm text-ui-on-surface-muted break-words">
          {description}
        </p>
      </div>
      <ButtonToogle
        value={required ? true : value}
        cantInteract={required}
        onChange={onChange}
        aria-labelledby={titleId}
        aria-describedby={descId}
      />
    </li>
  );
}

export default CookieBanner;
