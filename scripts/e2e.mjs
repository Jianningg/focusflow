import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const findings = [];
try {
  for (const [role, password, pages] of [
    [
      "student",
      "Student123!",
      ["我的課程", "通知中心", "個人資料", "問題回報", "精選短片"],
    ],
    [
      "teacher",
      "Teacher123!",
      ["課程管理", "新增課程", "通知中心", "問題回報", "精選短片"],
    ],
    ["admin", "Admin123!", ["系統管理", "問題回報", "通知中心"]],
  ]) {
    const context = await browser.newContext({
        viewport: { width: 1440, height: 960 },
      }),
      page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      "http://127.0.0.1:5173" + (role === "admin" ? "/admin" : ""),
    );
    if (role === "teacher")
      await page.getByRole("button", { name: "我是教師" }).click();
    await page.getByLabel("電子郵件").fill(role + "@focusflow.local");
    await page.getByLabel("密碼", { exact: true }).fill(password);
    await page.getByRole("button", { name: "登入學習空間" }).click();
    await page.getByRole("heading", { name: /你好/ }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: /你好/ }).waitFor();
    for (const name of pages) {
      await page
        .locator("nav")
        .getByRole("button", { name: new RegExp("^" + name) })
        .click();
      await page.waitForTimeout(300);
      const visibleErrors = await page.getByRole("alert").allInnerTexts();
      assert.deepEqual(visibleErrors, [], role + " " + name);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      role + " mobile overflow",
    );
    await page.screenshot({
      path: `artifacts/${role}-mobile.png`,
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    findings.push({
      role,
      sessionRestore: true,
      pages,
      mobileWidth: 390,
      pageErrors: errors,
    });
    await context.close();
  }
  await writeFile(
    "artifacts/e2e-evidence.json",
    JSON.stringify({ checkedAt: new Date().toISOString(), findings }, null, 2),
  );
  console.log("Three-role navigation, session restore and mobile layouts PASS");
} finally {
  await browser.close();
}
