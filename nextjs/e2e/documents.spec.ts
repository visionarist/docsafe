import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// Seeded by supabase/seed.sql.
const ADMIN_EMAIL = "admin@docsafe.test";
const ADMIN_PASSWORD = "docsafe-demo";

test("an admin can log in, create an application, upload a document and download it back", async ({
  page,
}) => {
  // The UI defaults to French; pin English so labels are stable.
  await page.addInitScript(() => window.localStorage.setItem("lang", "en"));

  await page.goto("/auth/login/password");
  await page.locator("#email").fill(ADMIN_EMAIL);
  await page.locator("#password").fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/app");

  const title = `E2E application ${Date.now()}`;
  await page.goto("/app/new-application");
  await page.locator("#title").fill(title);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/app\/applications\/[0-9a-f-]{36}$/);
  await expect(page.getByText(title).first()).toBeVisible();

  // Random bytes: the download must match byte for byte after the
  // encrypt-on-upload / decrypt-on-download round trip.
  const fileName = `e2e-${Date.now()}.bin`;
  const content = randomBytes(256 * 1024);
  // The page refuses uploads until its rooms have loaded and gives no visible
  // cue when they have, so pick the file again until the upload goes through.
  const uploadedFile = page.getByRole("checkbox", { name: fileName });
  await expect(async () => {
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: fileName, mimeType: "application/octet-stream", buffer: content });
    await expect(uploadedFile).toBeVisible({ timeout: 10_000 });
  }).toPass();

  // The application is brand new, so its only file menu belongs to our upload.
  const downloadPromise = page.waitForEvent("download");
  await page.getByTitle("Actions").click();
  await page.getByRole("button", { name: "Download", exact: true }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe(fileName);
  const downloaded = await readFile(await download.path());
  expect(downloaded.equals(content)).toBe(true);
});
