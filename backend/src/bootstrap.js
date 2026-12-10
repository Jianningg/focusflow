import { User } from "./models.js";
import bcrypt from "bcryptjs";

/** Called only by the production server, never exposed as a public route. */
export async function initializeAdmin({
  email = process.env.ADMIN_EMAIL,
  password = process.env.ADMIN_PASSWORD,
  name = process.env.ADMIN_NAME || "系統管理員",
} = {}) {
  const demoEmails = [
    "student@focusflow.local",
    "teacher@focusflow.local",
    "admin@focusflow.local",
  ];
  if (await User.exists({ email: { $in: demoEmails } }))
    throw Error("Production must use an independent database without public local demo accounts");
  if (await User.exists({ role: "admin" })) return { created: false };
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim()))
    throw Error("ADMIN_EMAIL is required to initialize an empty production database");
  if (typeof password !== "string" || [...password].length < 12 || Buffer.byteLength(password) > 72)
    throw Error("ADMIN_PASSWORD must contain at least 12 characters and at most 72 UTF-8 bytes");
  email = email.trim().toLowerCase();
  await User.init();
  if (await User.exists({ email }))
    throw Error("Administrator email already exists; an existing user will not be promoted");
  await User.create({
    name: String(name).trim().slice(0, 100) || "系統管理員",
    email,
    password: await bcrypt.hash(password, 12),
    role: "admin",
    active: true,
  });
  return { created: true };
}
