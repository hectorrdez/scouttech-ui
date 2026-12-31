import { expect, test, type Page } from "@playwright/test";
import { helperSource, type Helpers } from "./demo.js";

const products = ["scouttech", "scoutgroup", "scoutlog", "scoutpulse", "scoutmap", "scoutride", "scoutnet"] as const;
type Product = (typeof products)[number];
type Theme = "light" | "dark";

const widths = [360, 390, 768, 1024, 1280, 1440];
const names: Record<Product, string> = {
  scouttech: "ScoutTech",
  scoutgroup: "ScoutGroup",
  scoutlog: "ScoutLog",
  scoutpulse: "ScoutPulse",
  scoutmap: "ScoutMap",
  scoutride: "ScoutRide",
  scoutnet: "ScoutNet",
};

async function openHeader(page: Page, product: Product, theme: Theme = "light", width = 360) {
  await page.setViewportSize({ width, height: 700 });
  await page.goto(`/?appheader=${product}&theme=${theme}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("html")).toHaveAttribute("data-demo", product);
  await expect(page.getByRole("banner")).toBeVisible();
  // Colours settle at once: the brand theme is applied after mount and buttons animate towards it.
  await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important }" });
  await page.addScriptTag({ content: helperSource });
  return page.getByRole("banner");
}

/** Every layout problem of the bar, as readable strings. */
function layoutProblems(page: Page, brand: string) {
  return page.evaluate((name) => {
    const header = document.querySelector("header") as HTMLElement;
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > window.innerWidth) problems.push("page scrolls horizontally");
    if (header.scrollWidth > header.clientWidth + 1) problems.push("header content overflows");
    if (header.getBoundingClientRect().height !== 64) {
      problems.push(`height ${header.getBoundingClientRect().height}`);
    }
    const controls = [...header.querySelectorAll<HTMLElement>("a, button, input")]
      .map((el) => ({ el, rect: el.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width > 1 && rect.height > 1);
    for (const [i, a] of controls.entries()) {
      const label = a.el.getAttribute("aria-label") ?? a.el.textContent ?? a.el.tagName;
      if (a.el.scrollHeight > a.el.clientHeight + 1) problems.push(`content taller than control: ${label}`);
      if (a.rect.left < -0.5 || a.rect.right > window.innerWidth + 0.5) problems.push(`out of screen: ${label}`);
      if (a.rect.top < 0 || a.rect.bottom > 64) problems.push(`outside the bar: ${label}`);
      for (const b of controls.slice(i + 1)) {
        const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
        const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
        if (x > 0.5 && y > 0.5) {
          problems.push(`overlap: ${label} / ${b.el.getAttribute("aria-label") ?? b.el.textContent}`);
        }
      }
    }
    const title = [...header.querySelectorAll<HTMLElement>("span")].find(
      (el) => el.children.length === 0 && el.textContent === name,
    );
    if (!title) problems.push("brand name missing");
    else {
      const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
      if (title.getBoundingClientRect().height > lineHeight + 1) problems.push("brand name wraps");
      if (title.scrollWidth > title.clientWidth + 1) problems.push("brand name clipped");
    }
    return problems;
  }, brand);
}

for (const width of widths) {
  test(`app header: layout of the six products at ${width}px`, async ({ page }) => {
    for (const product of products) {
      const header = await openHeader(page, product, "light", width);
      await expect(header.getByText("by ScoutTech")).toBeVisible();
      expect.soft(await layoutProblems(page, names[product]), product).toEqual([]);
    }
  });
}

test("app header: account panel, header menu and search row fit at 360px", async ({ page }) => {
  for (const product of products) {
    const header = await openHeader(page, product);
    const trigger = header.getByRole("button", { name: /^Menú de / });
    await trigger.click();
    const panel = header.getByTestId("account-panel");
    await expect(panel).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.x, product).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, product).toBeLessThanOrEqual(360);
    await expect(panel.getByRole("button", { name: "Cerrar sesión" })).toBeVisible();
    await expect(panel.getByRole("radio", { name: "Tema oscuro" })).toBeVisible();
  }

  const map = await openHeader(page, "scoutmap");
  await map.getByRole("button", { name: "Abrir menú" }).click();
  const menu = map.getByRole("navigation", { name: "Principal móvil" });
  await expect(menu.getByRole("link")).toHaveCount(8);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  const log = await openHeader(page, "scoutlog");
  await log.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(log.getByRole("searchbox", { name: "Buscar actividades" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("app header: keyboard opens the account menu and Escape returns focus", async ({ page }) => {
  const header = await openHeader(page, "scoutgroup", "light", 1280);
  const trigger = header.getByRole("button", { name: /^Menú de / });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(header.getByTestId("account-panel")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(header.getByTestId("account-panel").locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(header.getByTestId("account-panel")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

for (const theme of ["light", "dark"] as const) {
  test(`app header: brand, tagline and account panel contrast, ${theme}`, async ({ page }) => {
    for (const product of products) {
      const header = await openHeader(page, product, theme, 1440);
      await header.getByRole("button", { name: /^Menú de / }).click();
      const low = await header.evaluate((node) => {
        const h = (window as unknown as { __h: Helpers }).__h;
        return [...node.querySelectorAll<HTMLElement>("span, p, a, button")]
          .filter((el) => [...el.childNodes].some((child) => child.nodeType === 3 && child.textContent?.trim()))
          .filter((el) => el.getBoundingClientRect().width > 1)
          .map((el) => ({
            text: el.textContent,
            ratio: h.contrast(h.parseColor(getComputedStyle(el).color), h.effectiveBackground(el)),
          }))
          .filter((entry) => entry.ratio < 4.5);
      });
      expect(low, product).toEqual([]);
    }
  });
}
