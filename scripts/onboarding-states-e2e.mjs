import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
async function login(page, role, password) {
  await page.goto("http://127.0.0.1:5173/");
  if (role === "teacher")
    await page.getByRole("button", { name: "我是教師" }).click();
  await page
    .getByLabel("電子郵件", { exact: true })
    .fill(`${role}@focusflow.local`);
  await page.getByLabel("密碼", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登入學習空間" }).click();
  await page.getByRole("heading", { name: /你好/ }).waitFor();
}
async function studentStates() {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/v1/courses", async (route) => {
    await gate;
    try {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "課程驗收連線失敗" }),
      });
    } catch {}
  });
  try {
    await login(page, "student", "Student123!");
    await page
      .getByRole("status")
      .filter({ hasText: "正在讀取課程" })
      .waitFor({ timeout: 5000 });
    assert.equal(
      await page.getByRole("heading", { name: "等待教師加入課程" }).count(),
      0,
    );
    release();
    await page
      .getByRole("alert")
      .filter({ hasText: "課程驗收連線失敗" })
      .waitFor();
    assert.equal(
      await page.getByRole("heading", { name: "等待教師加入課程" }).count(),
      0,
    );
    await page.unroute("**/api/v1/courses");
    await page.getByRole("button", { name: "重試課程", exact: true }).click();
    await page
      .getByRole("button")
      .filter({ hasText: "資料庫設計與應用" })
      .first()
      .waitFor();
    assert.equal(
      await page.getByRole("button", { name: "重試課程", exact: true }).count(),
      0,
    );
  } finally {
    release();
    await context.close();
  }
}
async function teacherStates() {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route("**/api/v1/courses/*/enrollments", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "名單驗收連線失敗" }),
    }),
  );
  try {
    await login(page, "teacher", "Teacher123!");
    await page
      .getByRole("button")
      .filter({ hasText: "資料庫設計與應用" })
      .first()
      .click();
    await page.getByRole("button", { name: "教材與名單管理" }).click();
    await page
      .getByRole("button", { name: "重新讀取名單", exact: true })
      .waitFor({ timeout: 5000 });
    const guide = page.getByRole("region", { name: "完成課程設定" });
    assert.match(await guide.innerText(), /名單讀取失敗/);
    assert.doesNotMatch(await guide.innerText(), /正在讀取名單/);
    await page.unroute("**/api/v1/courses/*/enrollments");
    await page
      .getByRole("button", { name: "重新讀取名單", exact: true })
      .click();
    await page
      .getByRole("button", { name: "重新讀取名單", exact: true })
      .waitFor({ state: "detached" });
    assert.match(await guide.innerText(), /已指派/);
  } finally {
    await context.close();
  }
}
try {
  const results = await Promise.allSettled([studentStates(), teacherStates()]);
  for (let index = 0; index < results.length; index++) {
    const result = results[index];
    if (result.status === "rejected")
      console.error(
        `${index === 0 ? "Student" : "Teacher"} state scenario failed: ${result.reason.message}`,
      );
  }
  assert.ok(
    results.every((result) => result.status === "fulfilled"),
    "All loading/error/retry scenarios must pass",
  );
  await writeFile(
    "artifacts/onboarding-states-evidence.json",
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        scope:
          "local real app; transport delays/failures injected only at HTTP boundary",
        checks: [
          "Student sees pending, then explicit course failure, never an enrollment empty state; retry loads actual course",
          "Teacher roster failure stops pending wording and offers retry; retry loads actual enrollments",
        ],
      },
      null,
      2,
    ) + "\n",
  );
  console.log("PASS 2 loading/error/retry scenarios");
} finally {
  await browser.close();
}
