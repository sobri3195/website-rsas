// Helper uji bersama: baca .env, derive URL Neon, login & pemanggilan Data API.
// Kata sandi pengguna uji TIDAK disimpan di repo — lewat E2E_USER_PASSWORD.
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const envText = await readFile(new URL("../.env", import.meta.url), "utf8");
export const env = (key) => {
  const line = envText.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim().replace(/^"|"$/g, "") : "";
};

export const DATABASE_URL = env("DATABASE_URL") || env("DATABASE_URL_UNPOOLED");
export const DATA_API_URL = env("VITE_NEON_URL").replace(/\/+$/, "");
export const AUTH_BASE = env("NEON_AUTH_BASE_URL") || (() => {
  if (!DATA_API_URL) return "";
  try {
    const u = new URL(DATA_API_URL);
    if (!u.hostname.includes(".apirest.")) return "";
    u.hostname = u.hostname.replace(".apirest.", ".neonauth.");
    u.pathname = `${u.pathname.replace(/\/+$/, "")}/auth`;
    return `${u.origin}${u.pathname}`;
  } catch { return ""; }
})();

export function sql() { return neon(DATABASE_URL); }

export const TEST_EMAIL = process.env.E2E_USER_EMAIL || "rsas-test@example.com";
export const TEST_PASSWORD = process.env.E2E_USER_PASSWORD || "";

// Neon Auth menolak permintaan tanpa Origin yang terdaftar sebagai trusted
// domain. Dev server lokal memakai port 5190 (sudah di-allow-localhost).
export const ORIGIN = process.env.E2E_ORIGIN || "http://localhost:5190";

export function authUrl(path) { return `${AUTH_BASE}${path}`; }
export function dataUrl(path) { return `${DATA_API_URL}/rest/v1/${path}`; }

export async function authRequest(path, { method = "POST", body, cookie = "", headers = {} } = {}) {
  const hdrs = { "Content-Type": "application/json", Origin: ORIGIN, ...headers };
  if (cookie) hdrs.Cookie = cookie;
  const res = await fetch(authUrl(path), {
    method,
    headers: hdrs,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text().catch(() => "");
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, data, text, headers: res.headers, setCookie: res.headers.get("set-cookie") || "" };
}

/** Login uji → { jwt, user, cookie }. JWT dari header Set-Auth-Jwt (get-session). */
export async function login(email, password) {
  const { status, data, headers, setCookie } = await authRequest("/sign-in/email", {
    body: { email, password },
  });
  if (status !== 200) throw new Error(`login ${status}: ${JSON.stringify(data)?.slice(0, 200)}`);
  const cookie = setCookie ? setCookie.split(";")[0] : "";
  const sess = await authRequest("/get-session", { method: "GET", cookie });
  const jwt = sess.headers.get("set-auth-jwt") || "";
  if (!jwt) throw new Error("JWT kosong setelah get-session");
  return { jwt, user: data?.user || {}, token: data?.token || "", cookie, sessData: sess.data };
}

export async function anonToken() {
  const res = await fetch(authUrl("/token/anonymous"));
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.token) throw new Error(`anon token ${res.status}`);
  return data.token;
}

export async function dataRequest(path, { method = "GET", jwt = "", body, prefer } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(dataUrl(path), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text().catch(() => "");
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status: res.status, data, text };
}

export async function rpc(name, params, jwt) {
  return dataRequest(`rpc/${name}`, { method: "POST", jwt, body: params });
}
export async function select(table, filter, jwt) {
  return dataRequest(`${table}?${filter}`, { jwt });
}
export async function insert(table, row, jwt) {
  return dataRequest(`${table}?select=data`, { method: "POST", jwt, body: row, prefer: "return=representation" });
}

export const stamp = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
