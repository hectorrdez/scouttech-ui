import type { EngineLabels, EngineOutcome, EngineStep } from "./guided-tour-engine.js";

/** One stop of a tour. `target` is the value of a `data-tour` attribute, never a CSS class. */
export type GuidedTourStep = {
  target: string;
  title: string;
  body: string;
  /** Kept only when `location.pathname` equals it. The helper never navigates. */
  route?: string;
};

export type GuidedTourLabels = Partial<{
  next: string;
  back: string;
  skip: string;
  done: string;
  /** Use {{current}} and {{total}}. */
  progress: string;
}>;

export type GuidedTourOptions = {
  /** Identifies the tour for the product's own seen-state (the library stores nothing). */
  key: string;
  version: number;
  steps: readonly GuidedTourStep[];
  labels?: GuidedTourLabels;
  onFinished?: (tour: { key: string; version: number }) => void;
  onSkipped?: (tour: { key: string; version: number }) => void;
};

export type GuidedTourStartResult =
  | { started: true; steps: number }
  | { started: false; reason: "no-target" | "blocked" | "unavailable" };

const defaultLabels: EngineLabels = {
  next: "Siguiente",
  back: "Atrás",
  skip: "Omitir",
  done: "Finalizar",
  progress: "{{current}} de {{total}}",
};

const blockingSelector = '[role="dialog"][aria-modal="true"]';

let running = false;

function targetSelector(target: string): string {
  return `[data-tour="${target.replace(/["\\]/g, "\\$&")}"]`;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Starts a guided tour over the page's `data-tour` targets. Steps with a missing target (or a
 * route other than the current one) are left out. If no step is left, or a modal or another tour
 * is open, nothing starts and the result says why. If driver.js cannot load or start, the result is
 * "unavailable" and a later tour can still start. driver.js loads only when a tour starts.
 */
export async function startGuidedTour(options: GuidedTourOptions): Promise<GuidedTourStartResult> {
  if (running || document.querySelector(blockingSelector)) return { started: false, reason: "blocked" };
  const path = window.location.pathname;
  const steps: EngineStep[] = [];
  for (const step of options.steps) {
    if (step.route !== undefined && step.route !== path) continue;
    const element = document.querySelector(targetSelector(step.target));
    if (!element) continue;
    steps.push({ element, title: step.title, description: step.body });
  }
  if (steps.length === 0) return { started: false, reason: "no-target" };

  running = true;
  const labels: EngineLabels = { ...defaultLabels, ...options.labels };
  const tour = { key: options.key, version: options.version };
  try {
    const { runTour } = await import("./guided-tour-engine.js");
    runTour({
      steps,
      labels,
      reducedMotion: prefersReducedMotion(),
      onEnd: (outcome: EngineOutcome) => {
        running = false;
        if (outcome === "finished") options.onFinished?.(tour);
        else options.onSkipped?.(tour);
      },
    });
  } catch {
    running = false;
    return { started: false, reason: "unavailable" };
  }
  return { started: true, steps: steps.length };
}
