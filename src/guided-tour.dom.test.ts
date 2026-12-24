import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startGuidedTour, type GuidedTourStep } from "./guided-tour.js";

const steps: GuidedTourStep[] = [
  { target: "menu", title: "Menu", body: "Open the menu." },
  { target: "cards", title: "Cards", body: "Your cards." },
];

function popover(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".driver-popover");
}

function nextButton(): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(".driver-popover-next-btn");
  if (!button) throw new Error("next button missing");
  return button;
}

function pressKey(key: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  window.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
}

describe("guided tour with the real driver.js", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <button id="trigger" type="button">Start tour</button>
      <nav>
        <div data-tour="menu">Menu</div>
        <button data-tour="cards" type="button">Cards</button>
      </nav>`;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    pressKey("Escape");
    document.querySelectorAll(".driver-popover, .driver-overlay, .driver-active-element").forEach((node) => node.remove());
    document.body.classList.remove("driver-active");
    document.body.innerHTML = "";
  });

  it("renders the first step and skips it with Escape", async () => {
    const onSkipped = vi.fn();
    const onFinished = vi.fn();
    const result = await startGuidedTour({ key: "k", version: 1, steps, onSkipped, onFinished });
    expect(result).toEqual({ started: true, steps: 2 });
    expect(popover()?.textContent).toContain("Menu");
    pressKey("Escape");
    expect(onSkipped).toHaveBeenCalledWith({ key: "k", version: 1 });
    expect(onFinished).not.toHaveBeenCalled();
  });

  it("skips with the skip button", async () => {
    const onSkipped = vi.fn();
    await startGuidedTour({ key: "k", version: 1, steps, onSkipped });
    const skip = Array.from(document.querySelectorAll<HTMLButtonElement>(".driver-popover button")).find(
      (button) => button.textContent === "Omitir",
    );
    skip?.click();
    expect(onSkipped).toHaveBeenCalledWith({ key: "k", version: 1 });
    expect(popover()).toBeNull();
  });

  it("walks the steps with the next button and finishes on the last one", async () => {
    const onFinished = vi.fn();
    await startGuidedTour({ key: "k", version: 2, steps, onFinished });
    nextButton().click();
    expect(popover()?.textContent).toContain("Cards");
    nextButton().click();
    expect(onFinished).toHaveBeenCalledWith({ key: "k", version: 2 });
    expect(popover()).toBeNull();
  });

  it("returns focus to the trigger after the tour ends", async () => {
    const trigger = document.getElementById("trigger") as HTMLButtonElement;
    trigger.focus();
    await startGuidedTour({ key: "k", version: 1, steps });
    pressKey("Escape");
    expect(document.activeElement).toBe(trigger);
  });
});
