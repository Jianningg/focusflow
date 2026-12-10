import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:4000/api/v1",
  course = "650000000000000000000010";
async function api(p, b, t) {
  const r = await fetch(base + p, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(t ? { Authorization: "Bearer " + t } : {}),
    },
    body: JSON.stringify(b),
  });
  assert.ok(r.ok);
  return r.json();
}
const email = `retry-${Date.now()}@test.local`,
  password = "RetryTest123!";
const user = await api("/auth/register", {
  name: "重送回歸測試",
  email,
  password,
});
const teacher = await api("/auth/login", {
  email: "teacher@focusflow.local",
  password: "Teacher123!",
  role: "teacher",
});
await api(`/courses/${course}/enrollments`, { email }, teacher.token);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5173");
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登入學習空間" }).click();
  await page
    .getByRole("button")
    .filter({ hasText: "資料庫設計與應用" })
    .first()
    .click();
  const ids = [];
  await page.route("**/courses/*/questions", async (route) => {
    ids.push(route.request().postDataJSON().requestId);
    const response = await route.fetch();
    if (ids.length === 1) await route.abort("failed");
    else await route.fulfill({ response });
  });
  await page.getByLabel("課程提問").fill("什麼是資料正規化？");
  await page.getByRole("button", { name: "送出問題" }).click();
  await page.getByRole("alert").waitFor();
  await page.getByRole("button", { name: "送出問題" }).click();
  await page.locator(".exchange").waitFor();
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1], "Network retry must reuse requestId");
  const history = await (
    await fetch(base + `/courses/${course}/messages`, {
      headers: { Authorization: "Bearer " + user.token },
    })
  ).json();
  assert.equal(history.messages.length, 1);
  console.log(
    "Accepted server response lost then retried: same requestId and one stored answer PASS",
  );
} finally {
  await browser.close();
}
