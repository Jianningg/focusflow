import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, rename, chmod } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE = "https://focusflow-uil8.onrender.com";
const identities = [
  { name: "展示教師", email: "teacher.demo@example.com", role: "teacher" },
  { name: "展示學生", email: "student.demo@example.com", role: "student" },
];

export async function provisionDemoUsers({
  baseUrl = SITE,
  email = process.env.FOCUSFLOW_ADMIN_EMAIL,
  password = process.env.FOCUSFLOW_ADMIN_PASSWORD,
  directory = fileURLToPath(
    new URL("../.local/private/provisioned-users", import.meta.url),
  ),
} = {}) {
  if (!email || !password)
    throw Error(
      "Set FOCUSFLOW_ADMIN_EMAIL and FOCUSFLOW_ADMIN_PASSWORD in secure environment settings",
    );
  const url = new URL(baseUrl);
  if (
    url.username ||
    url.password ||
    (url.origin !== SITE &&
      !(url.protocol === "http:" && url.hostname === "127.0.0.1"))
  )
    throw Error(
      "Only the authorized FocusFlow site or a local test server is allowed",
    );
  const origin = url.origin;
  async function request(route, body, token, expected = 200) {
    const response = await fetch(origin + "/api/v1" + route, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(60000),
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    // Never echo response bodies, credentials, tokens or administrator input.
    if (response.status !== expected)
      throw Error(
        `${route} returned HTTP ${response.status}; no credentials logged`,
      );
    return response.json();
  }
  const administrator = await request("/auth/login", {
    email,
    password,
    role: "admin",
  });
  if (administrator.user?.role !== "admin" || !administrator.token)
    throw Error("An authenticated administrator is required");
  const { users } = await request("/admin/users", null, administrator.token);
  if (!Array.isArray(users))
    throw Error("Invalid users response; no accounts changed");

  const stateFile = path.join(directory, "accounts.json");
  let state;
  try {
    state = JSON.parse(await readFile(stateFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT")
      throw Error(
        "Saved credentials file is invalid or unreadable; left unchanged",
      );
  }
  if (
    state &&
    (state.origin !== origin ||
      !Array.isArray(state.accounts) ||
      state.accounts.length !== 2 ||
      state.accounts.some(
        (account, index) =>
          account.email !== identities[index].email ||
          account.role !== identities[index].role ||
          typeof account.password !== "string" ||
          account.password.length < 16,
      ))
  )
    throw Error(
      "Saved credentials belong to another target or are invalid; left unchanged",
    );

  // Check every target before creating either user. Never reset an occupied email.
  for (const identity of identities) {
    const existing = users.find((user) => user.email === identity.email);
    if (
      existing &&
      (!state || existing.role !== identity.role || existing.active !== true)
    )
      throw Error(
        `${identity.email} already exists without matching saved credentials and role; no accounts changed`,
      );
  }
  state ??= {
    origin,
    accounts: identities.map((identity) => ({
      ...identity,
      password: randomBytes(24).toString("base64url"),
      state: "planned",
    })),
  };
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await chmod(directory, 0o700);
  const save = async () => {
    const temporary = stateFile + ".tmp";
    await writeFile(temporary, JSON.stringify(state, null, 2) + "\n", {
      mode: 0o600,
    });
    await chmod(temporary, 0o600);
    await rename(temporary, stateFile);
  };
  // Save random passwords privately before any remote mutation so an interrupted run can resume.
  await save();
  async function verify(account) {
    const session = await request("/auth/login", {
      email: account.email,
      password: account.password,
      role: account.role,
    });
    const me = await request("/auth/me", null, session.token);
    if (me.user?.email !== account.email || me.user?.role !== account.role)
      throw Error("Created account identity verification failed");
    await request("/courses", null, session.token);
    await request("/admin/users", null, session.token, 403);
    account.state = "verified";
    await save();
  }
  // Authenticate existing accounts before creating missing ones; make no guesses or password resets.
  for (const account of state.accounts) {
    if (users.some((user) => user.email === account.email))
      await verify(account);
  }
  let created = 0;
  for (const account of state.accounts) {
    if (users.some((user) => user.email === account.email)) continue;
    await request(
      "/admin/users",
      {
        name: account.name,
        email: account.email,
        password: account.password,
        role: account.role,
      },
      administrator.token,
      201,
    );
    account.state = "created";
    await save();
    created++;
    await verify(account);
  }
  const credentialsFile = path.join(directory, "focusflow-accounts.csv");
  const quote = (value) => '"' + String(value).replaceAll('"', '""') + '"';
  const rows = [
    ["身分", "姓名", "Email", "密碼", "登入網址"],
    ...state.accounts.map((account) => [
      account.role === "teacher" ? "教師" : "學生",
      account.name,
      account.email,
      account.password,
      origin + "/",
    ]),
  ];
  await writeFile(
    credentialsFile,
    "\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\n") + "\n",
    { mode: 0o600 },
  );
  await chmod(credentialsFile, 0o600);
  return {
    created,
    verified: state.accounts.length,
    credentialsFile,
    accounts: identities.map(({ email, role }) => ({ email, role })),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  try {
    const result = await provisionDemoUsers();
    console.log(
      `Created ${result.created}; verified ${result.verified} role accounts.`,
    );
    console.log(`Private account download: ${result.credentialsFile}`);
  } catch (error) {
    // Error messages intentionally exclude response data and secret values.
    console.error(
      error instanceof TypeError
        ? "Connection failed; check the approved network route before retrying."
        : error.message,
    );
    process.exitCode = 1;
  }
}
