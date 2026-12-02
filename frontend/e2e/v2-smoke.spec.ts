import { test, expect } from "@playwright/test";

const FORBIDDEN_V1_TERMS = ["Billing", "BYOK", "PR Review", "AST X-Ray", "Daily limit loading"];

test.describe("Anuvaad V2 Smoke", () => {
  test("homepage renders calm editorial copy without V1 bloat", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Understand any code.")).toBeVisible();

    const bodyText = await page.locator("body").innerText();
    for (const term of FORBIDDEN_V1_TERMS) {
      expect(bodyText).not.toContain(term);
    }
  });

  test("Studio route loads cleanly", async ({ page }) => {
    await page.goto("/dashboard/translate");
    await expect(page.getByRole("heading", { name: "Studio" })).toBeVisible();
    await expect(page.getByRole("button", { name: /explain in english/i })).toBeVisible();
  });
});
