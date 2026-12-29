import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getRawSetting, setRawSetting } from "./db";

export const SESSION_COOKIE_NAME = "parcel_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const DEFAULT_INITIAL_PASSCODE = "123456";

function getSessionSecret(): string {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  const stored = getRawSetting("authSecret");
  if (stored) return stored;

  const generated = crypto.randomBytes(32).toString("hex");
  setRawSetting("authSecret", generated);
  return generated;
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto
    .scryptSync(passcode, salt, 32)
    .toString("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isUsingDefaultPasscode(): boolean {
  if (process.env.AUTH_PASSCODE && process.env.AUTH_PASSCODE.trim()) {
    return false;
  }
  return !getRawSetting("authPasscodeHash");
}

export function isEnvPasscodeLocked(): boolean {
  return Boolean(process.env.AUTH_PASSCODE && process.env.AUTH_PASSCODE.trim());
}

export function verifyPasscode(input: string): boolean {
  const candidate = input.trim();
  if (!candidate) return false;

  // 1. Environment variable takes highest priority
  const envPass = process.env.AUTH_PASSCODE?.trim();
  if (envPass) {
    return safeEqualHex(candidate, envPass);
  }

  // 2. Stored salted hash in SQLite
  const stored = getRawSetting("authPasscodeHash");
  if (stored && stored.includes(":")) {
    const [salt, expectedHash] = stored.split(":");
    const actualHash = hashPasscode(candidate, salt);
    return safeEqualHex(actualHash, expectedHash);
  }

  // 3. Fallback default initial passcode
  return safeEqualHex(candidate, DEFAULT_INITIAL_PASSCODE);
}

export function updateStoredPasscode(newPasscode: string): void {
  const clean = newPasscode.trim();
  if (clean.length < 4) {
    throw new Error("口令长度至少 4 位");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = hashPasscode(clean, salt);
  setRawSetting("authPasscodeHash", `${salt}:${hash}`);
}

export function createSessionToken(): string {
  const secret = getSessionSecret();
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const nonce = crypto.randomBytes(8).toString("hex");
  const payload = `${expiresAt}.${nonce}`;
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payload)
    .digest("hex");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresStr, nonce, sig] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return false;
  }

  const secret = getSessionSecret();
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`${expiresStr}.${nonce}`)
    .digest("hex");

  return safeEqualHex(sig, expectedSig);
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireApiAuth(): Promise<NextResponse | null> {
  const ok = await isAuthenticated();
  if (!ok) {
    return NextResponse.json({ error: "未登录或登录已过期" }, { status: 401 });
  }
  return null;
}
