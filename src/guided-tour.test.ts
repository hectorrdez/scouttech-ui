import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startGuidedTour, type GuidedTourStep } from "./guided-tour.js";

type FakeDriverConfig = {
  steps: { element: Element; popover: { title: string; description: string } }[];
  animate: boolean;
  smoothScroll: boolean;
  nextBtnText: string;
  prevBtnText: string;
  doneBtnText: string;
  progressText: string;
  onPopoverRender: (popover: FakePopover, opts: { driver: FakeDriver }) => void;
  onNextClick: (element: unknown, step: unknown, opts: { driver: FakeDriver }) => void;
  onDestroyed: () => void;
};

type FakePopover = {
  wrapper: HTMLElement;
  nextButton: HTMLButtonElement;
  previousButton: HTMLButtonElement;
  footerButtons: HTMLElement;
};

type FakeDriver = {
  drive: () => void;
  moveNext: () => void;
  movePrevious: () => void;
  destroy: () => void;
  isLastStep: () => boolean;
  getActiveIndex: () => number;
};

const fake = vi.hoisted(() => ({
  factoryCalls: 0,
  failNextDriver: false,
  config: undefined as FakeDriverConfig | undefined,
  instance: undefined as FakeDriver | undefined,
}));

vi.mock("driver.js", () => {
  fake.factoryCalls += 1;
  return {
    driver: (config: FakeDriverConfig): FakeDriver => {
      if (fake.failNextDriver) {
        fake.failNextDriver = false;
        throw new Error("driver failed");
      }
      let index = 0;
      let destroyed = false;
      const total = config.steps.length;
      const instance: FakeDriver = {
        drive: () => undefined,
        moveNext: () => {
          if (index < total - 1) index += 1;
          else instance.destroy();
        },
        movePrevious: () => {
          if (index > 0) index -= 1;
        },
        destroy: () => {
          if (destroyed) return;
          destroyed = true;
          config.onDestroyed();
        },
        isLastStep: () => index === total - 1,
        getActiveIndex: () => index,
      };
      fake.config = config;
      fake.instance = instance;
      return instance;
    },
  };
});

const steps: GuidedTourStep[] = [
  { target: "menu", title: "Menu", body: "Open the menu." },
  { target: "cards", title: "Cards", body: "Your cards." },
  { target: "help", title: "Help", body: "Ask for help." },
];

function config(): FakeDriverConfig {
  if (!fake.config) throw new Error("driver was not created");
  return fake.config;
}

function fakeDriver(): FakeDriver {
  if (!fake.instance) throw new Error("driver was not created");
  return fake.instance;
}

function renderPopover(): FakePopover {
  const footerButtons = document.createElement("div");
  const popover: FakePopover = {
    wrapper: document.createElement("div"),
    nextButton: document.createElement("button"),
    previousButton: document.createElement("button"),
    footerButtons,
  };
  config().onPopoverRender(popover, { driver: fakeDriver() });
  return popover;
}

function clickNext() {
  config().onNextClick(undefined, undefined, { driver: fakeDriver() });
}

function clickSkip(popover: FakePopover) {
  const skip = Array.from(popover.footerButtons.querySelectorAll("button")).find(
    (button) => button.textContent === "Omitir",
  );
  if (!skip) throw new Error("skip button missing");
  skip.click();
}

describe("guided tour", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <button id="trigger" type="button">Start tour</button>
      <nav>
        <div data-tour="menu">Menu</div>
        <button data-tour="cards" type="button">Cards</button>
        <div data-tour="help">Help</div>
      </nav>`;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    fake.instance?.destroy();
    fake.instance = undefined;
    fake.config = undefined;
    document.body.innerHTML = "";
  });

  it("loads driver.js only when a tour starts", async () => {
    expect(fake.factoryCalls).toBe(0);
    await startGuidedTour({ key: "k", version: 1, steps });
    expect(fake.factoryCalls).toBe(1);
  });

  it("reports unavailable when driver.js fails to start, and a later tour still starts", async () => {
    fake.failNextDriver = true;
    const onSkipped = vi.fn();
    const first = await startGuidedTour({ key: "k", version: 1, steps, onSkipped });
    expect(first).toEqual({ started: false, reason: "unavailable" });
    expect(onSkipped).not.toHaveBeenCalled();
    expect(await startGuidedTour({ key: "k", version: 1, steps })).toEqual({ started: true, steps: 3 });
  });

  it("starts with the steps whose target exists and reports their count", async () => {
    const result = await startGuidedTour({
      key: "scoutgroup",
      version: 1,
      steps: [steps[0]!, { ...steps[1]!, target: "missing" }, steps[2]!],
    });
    expect(result).toEqual({ started: true, steps: 2 });
    expect(config().steps.map((step) => step.popover.title)).toEqual(["Menu", "Help"]);
    expect(config().steps[0]!.element).toBe(document.querySelector('[data-tour="menu"]'));
  });

  it("finishes after next on the last step and reports finished", async () => {
    const onFinished = vi.fn();
    const onSkipped = vi.fn();
    await startGuidedTour({ key: "scoutlog", version: 2, steps, onFinished, onSkipped });
    clickNext();
    expect(fakeDriver().getActiveIndex()).toBe(1);
    clickNext();
    expect(fakeDriver().getActiveIndex()).toBe(2);
    clickNext();
    expect(onFinished).toHaveBeenCalledWith({ key: "scoutlog", version: 2 });
    expect(onSkipped).not.toHaveBeenCalled();
  });

  it("goes back one step with previous", async () => {
    await startGuidedTour({ key: "k", version: 1, steps });
    clickNext();
    fakeDriver().movePrevious();
    expect(fakeDriver().getActiveIndex()).toBe(0);
  });

  it("reports skipped when the skip button is used", async () => {
    const onFinished = vi.fn();
    const onSkipped = vi.fn();
    await startGuidedTour({ key: "scoutpulse", version: 3, steps, onFinished, onSkipped });
    clickSkip(renderPopover());
    expect(onSkipped).toHaveBeenCalledWith({ key: "scoutpulse", version: 3 });
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("reports skipped on Escape or close and works without callbacks", async () => {
    const onSkipped = vi.fn();
    await startGuidedTour({ key: "k", version: 1, steps, onSkipped });
    fakeDriver().destroy();
    expect(onSkipped).toHaveBeenCalledTimes(1);

    await startGuidedTour({ key: "k", version: 1, steps });
    expect(() => fakeDriver().destroy()).not.toThrow();
  });

  it("returns focus to the element focused before the tour", async () => {
    const trigger = document.getElementById("trigger") as HTMLButtonElement;
    trigger.focus();
    await startGuidedTour({ key: "k", version: 1, steps });
    (document.querySelector('[data-tour="cards"]') as HTMLButtonElement).focus();
    fakeDriver().destroy();
    expect(document.activeElement).toBe(trigger);
  });

  it("does not start when no step has a valid target", async () => {
    const onFinished = vi.fn();
    const result = await startGuidedTour({
      key: "k",
      version: 1,
      steps: [{ target: "nope", title: "x", body: "y" }],
      onFinished,
    });
    expect(result).toEqual({ started: false, reason: "no-target" });
    expect(fake.instance).toBeUndefined();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("does not start over an open modal dialog", async () => {
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    document.body.appendChild(dialog);
    const result = await startGuidedTour({ key: "k", version: 1, steps });
    expect(result).toEqual({ started: false, reason: "blocked" });
    expect(fake.instance).toBeUndefined();
  });

  it("does not start a second tour while one is running, and can start again after it ends", async () => {
    await startGuidedTour({ key: "k", version: 1, steps });
    expect(await startGuidedTour({ key: "k", version: 1, steps })).toEqual({ started: false, reason: "blocked" });
    fakeDriver().destroy();
    expect(await startGuidedTour({ key: "k", version: 1, steps })).toEqual({ started: true, steps: 3 });
  });

  it("keeps route-bound steps only on their route", async () => {
    const result = await startGuidedTour({
      key: "k",
      version: 1,
      steps: [
        { ...steps[0]!, route: "/elsewhere" },
        { ...steps[1]!, route: window.location.pathname },
      ],
    });
    expect(result).toEqual({ started: true, steps: 1 });
    expect(config().steps[0]!.popover.title).toBe("Cards");
  });

  it("uses the Spanish default labels and accepts overrides", async () => {
    await startGuidedTour({ key: "k", version: 1, steps });
    expect(config().nextBtnText).toBe("Siguiente");
    expect(config().prevBtnText).toBe("Atrás");
    expect(config().doneBtnText).toBe("Finalizar");
    expect(config().progressText).toBe("{{current}} de {{total}}");
    fakeDriver().destroy();

    await startGuidedTour({ key: "k", version: 1, steps, labels: { next: "Next", skip: "Skip" } });
    expect(config().nextBtnText).toBe("Next");
    expect(config().prevBtnText).toBe("Atrás");
    const popover = renderPopover();
    expect(popover.footerButtons.textContent).toContain("Skip");
  });

  it("applies ScoutTech theme tokens to the popover and the highlight", async () => {
    await startGuidedTour({ key: "k", version: 1, steps });
    const popover = renderPopover();
    expect(popover.wrapper.getAttribute("style")).toContain("var(--color-ui-surface)");
    expect(popover.nextButton.getAttribute("style")).toContain("var(--color-ui-primary)");
    expect(popover.previousButton.getAttribute("style")).toContain("var(--color-ui-outline)");
    expect(document.documentElement.style.getPropertyValue("--driver-raised-highlight-color")).toContain(
      "--color-ui-focus",
    );
    fakeDriver().destroy();
    expect(document.documentElement.style.getPropertyValue("--driver-raised-highlight-color")).toBe("");
  });

  it("turns animation off when reduced motion is requested", async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    await startGuidedTour({ key: "k", version: 1, steps });
    expect(config().animate).toBe(false);
    expect(config().smoothScroll).toBe(false);
  });

  it("animates when reduced motion is not requested", async () => {
    await startGuidedTour({ key: "k", version: 1, steps });
    expect(config().animate).toBe(true);
    expect(config().smoothScroll).toBe(true);
  });
});
