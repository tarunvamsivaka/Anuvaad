import { test, expect } from "@playwright/test";

const FORBIDDEN_V1_TERMS = ["Billing", "BYOK", "PR Review", "AST X-Ray", "Daily limit loading"];

test.describe("Anuvaad V2 Smoke", () => {
  test("homepage renders calm editorial copy and playground without V1 bloat", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Understand any code.")).toBeVisible();
    await expect(page.getByRole("button", { name: /explain in english/i })).toBeVisible();

    const bodyText = await page.locator("body").innerText();
    for (const term of FORBIDDEN_V1_TERMS) {
      expect(bodyText).not.toContain(term);
    }
  });

  test("signin renders cleanly and Studio loads or redirects to signin", async ({ page }) => {
    await page.goto("/signin");
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();

    await page.goto("/dashboard/translate");
    await expect(
      page.getByRole("heading", { name: /studio|welcome back/i })
    ).toBeVisible({ timeout: 15_000 });
  });
});
