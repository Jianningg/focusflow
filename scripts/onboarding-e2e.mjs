import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

const base = "http://127.0.0.1:5173";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const stamp = Date.now();
const teacher = `ui-teacher-${stamp}@test.local`;
const student = `ui-student-${stamp}@test.local`;
const password = "IsolatedUiTestPassword123!";
const evidence = [];
await mkdir("artifacts", { recursive: true });
async function login(page, role, email, secret) {
  await page.goto(base + (role === "admin" ? "/admin" : "/"));
  if (role === "teacher")
    await page.getByRole("button", { name: "我是教師" }).click();
  await page.getByLabel("電子郵件", { exact: true }).fill(email);
  await page.getByLabel("密碼", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "登入學習空間" }).click();
  await page.getByRole("heading", { name: /你好/ }).waitFor();
}
async function noOverflow(page) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "No document overflow",
  );
}
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await login(page, "admin", "admin@focusflow.local", "Admin123!");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "系統管理" })
    .click();
  await page
    .getByRole("heading", { name: "使用者與權限", exact: true })
    .waitFor({ timeout: 5000 });
  const form = page.getByRole("form", { name: "建立使用者" });
  for (const [email, role, name] of [
    [teacher, "teacher", "介面驗證教師"],
    [student, "student", "介面驗證學生"],
  ]) {
    await form.getByLabel("姓名", { exact: true }).fill(name);
    await form.getByLabel("Email", { exact: true }).fill(email);
    await form.getByLabel("初始密碼", { exact: true }).fill(password);
    await form
      .getByRole("combobox", { name: "身分", exact: true })
      .selectOption(role);
    await form.getByRole("button", { name: "建立帳號" }).click();
    await page
      .getByRole("status")
      .filter({ hasText: "使用者已建立" })
      .waitFor();
    await page.getByRole("row").filter({ hasText: email }).waitFor();
  }
  await page.getByLabel("搜尋使用者").fill(teacher);
  assert.equal(await page.getByRole("row").count(), 2);
  await page
    .getByRole("combobox", { name: "身分篩選", exact: true })
    .selectOption("student");
  await page.getByRole("heading", { name: "沒有符合條件的使用者" }).waitFor();
  await page.getByLabel("搜尋使用者").fill("");
  await page
    .getByRole("combobox", { name: "身分篩選", exact: true })
    .selectOption("all");
  await noOverflow(page);
  await page.screenshot({
    path: "artifacts/master-ui-admin.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.screenshot({
    path: "artifacts/master-ui-admin-mobile.png",
    fullPage: true,
  });
  const search = page.getByLabel("搜尋使用者");
  await search.focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await page
      .getByRole("combobox", { name: "身分篩選", exact: true })
      .evaluate((element) => element === document.activeElement),
    true,
  );
  assert.deepEqual(errors, []);
  evidence.push(
    "Administrator creates two local users, searches and filters, sees zero-result feedback, keyboard advances to role filter; desktop and 390px have no document overflow",
  );
  await context.close();

  for (const [role, email] of [
    ["teacher", teacher],
    ["student", student],
  ]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const page = await context.newPage();
    await login(page, role, email, password);
    await page.reload();
    await page.getByRole("heading", { name: /你好/ }).waitFor();
    if (role === "teacher") {
      await page
        .getByRole("button", { name: "建立第一門課程", exact: true })
        .click();
      await page
        .getByLabel("課程名稱", { exact: true })
        .fill(`介面驗證課程 ${stamp}`);
      await page.getByRole("button", { name: "建立課程", exact: true }).click();
      await page.getByRole("button", { name: "教材與名單管理" }).click();
      await page.getByRole("heading", { name: "完成課程設定" }).waitFor();
      await page
        .getByRole("region", { name: "完成課程設定" })
        .getByText("尚未加入教材", { exact: true })
        .waitFor();
    } else {
      await page.getByRole("heading", { name: "等待教師加入課程" }).waitFor();
      assert.equal(
        await page.getByRole("button", { name: "建立第一門課程" }).count(),
        0,
      );
    }
    await noOverflow(page);
    await page.screenshot({
      path: `artifacts/master-ui-${role}.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await noOverflow(page);
    evidence.push(
      `${role}: role-specific first steps, identity restored after reload, desktop and mobile layout`,
    );
    await context.close();
  }
  await writeFile(
    "artifacts/onboarding-evidence.json",
    JSON.stringify(
      {
        scope: "isolated local UI, not production account creation",
        verifiedAt: new Date().toISOString(),
        checks: evidence,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`PASS ${evidence.length} onboarding scenarios`);
} finally {
  await browser.close();
}
