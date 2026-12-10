import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  await page.goto("http://127.0.0.1:5173");
  await page.getByLabel("電子郵件").fill("student@example.com");
  await page.getByLabel("密碼", { exact: true }).fill("password123");
  await page.getByRole("button", { name: "登入學習空間" }).click();
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /服務|登入|連線/);
  await page.screenshot({ path: "/workspace/focusflow/.local/login.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  console.log(
    "Login validation, unavailable-service feedback, mobile layout: PASS",
  );
} finally {
  await browser.close();
}
