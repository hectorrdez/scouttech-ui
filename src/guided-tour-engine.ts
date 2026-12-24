import "driver.js/dist/driver.css";
import { driver, type Driver } from "driver.js";

/** Loaded only when a tour starts (see guided-tour.ts). Renders the steps with driver.js. */

export type EngineStep = {
  element: Element;
  title: string;
  description: string;
};

export type EngineLabels = {
  next: string;
  back: string;
  skip: string;
  done: string;
  progress: string;
};

export type EngineOutcome = "finished" | "skipped";

export type EngineOptions = {
  steps: EngineStep[];
  labels: EngineLabels;
  reducedMotion: boolean;
  onEnd: (outcome: EngineOutcome) => void;
};

const buttonBase =
  "font: inherit; font-size: 14px; line-height: 1; border-radius: 6px; padding: 8px 12px; cursor: pointer;";
const secondaryButton = `${buttonBase} background: transparent; color: var(--color-ui-primary); border: 1px solid var(--color-ui-outline);`;
const primaryButton = `${buttonBase} background: var(--color-ui-primary); color: var(--color-ui-on-primary); border: 1px solid var(--color-ui-primary);`;

function themePopover(wrapper: HTMLElement) {
  wrapper.style.cssText =
    "font-family: inherit; background: var(--color-ui-surface); color: var(--color-ui-on-surface); " +
    "border: 1px solid var(--color-ui-outline); border-radius: 12px; max-width: 340px; " +
    "box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);";
}

function styleButton(button: HTMLButtonElement, style: string) {
  button.style.cssText = style;
}

export function runTour(options: EngineOptions): void {
  const { steps, labels, reducedMotion, onEnd } = options;
  const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = document.documentElement;
  root.style.setProperty("--driver-raised-highlight-color", "var(--color-ui-focus)");
  let outcome: EngineOutcome | null = null;
  let instance: Driver | undefined;

  instance = driver({
    animate: !reducedMotion,
    smoothScroll: !reducedMotion,
    allowClose: true,
    allowKeyboardControl: true,
    showProgress: true,
    progressText: labels.progress,
    nextBtnText: labels.next,
    prevBtnText: labels.back,
    doneBtnText: labels.done,
    steps: steps.map((step) => ({
      element: step.element,
      popover: { title: step.title, description: step.description, side: "bottom", align: "start" },
    })),
    onPopoverRender: (popover, { driver: active }) => {
      themePopover(popover.wrapper);
      styleButton(popover.nextButton, primaryButton);
      styleButton(popover.previousButton, secondaryButton);
      const skipButton = document.createElement("button");
      skipButton.type = "button";
      skipButton.textContent = labels.skip;
      styleButton(skipButton, secondaryButton);
      skipButton.addEventListener("click", () => {
        outcome = "skipped";
        active.destroy();
      });
      popover.footerButtons.prepend(skipButton);
    },
    onNextClick: (_element, _step, { driver: active }) => {
      if (active.isLastStep()) outcome = "finished";
      active.moveNext();
    },
    onDestroyed: () => {
      root.style.removeProperty("--driver-raised-highlight-color");
      if (returnFocus?.isConnected) returnFocus.focus();
      onEnd(outcome ?? "skipped");
    },
  });
  instance.drive();
}
