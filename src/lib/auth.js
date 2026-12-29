/**
 * Neon Auth (Managed Better Auth) untuk login pegawai (email + kata sandi).
 *
 * Endpoint Better Auth di `NEON_AUTH_URL` (diturunkan di neon-config.js):
 *   - POST /sign-in/email     { email, password } → { token, user }
 *   - GET  /get-session       → header `Set-Auth-Jwt` berisi JWT untuk Data API
 *   - POST /sign-out
 *   - POST /request-password-reset { email, redirectTo }
 *   - POST /reset-password    { newPassword, token }
 *
 * Sesi dibaca sinkron dari localStorage supaya halaman internal tidak
 * berkedip ke layar login saat dimuat. JWT disimpan sebagai accessToken;
 * cookie sesi dikirim bersama fetch (`credentials: "include"`).
 * Metadata akun (nama/NRP/unit dan role `admin`/`sdm`/`komite_mutu`)
 * dibuat admin lewat Neon Auth.
 */

import { NEON_AUTH_URL as BASE, neonAuthConfigured } from "./neon-config";

const STORE = "rsau_auth_session";
const MANAGER_ROLES = ["admin", "sdm", "komite_mutu"];

const listeners = new Set();
let session = read();
let refreshing = null;

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE) || "null");
    return parsed?.user ? parsed : null;
  } catch {
    return null;
  }
}

function persist(next) {
  session = next;
  try {
    if (next) localStorage.setItem(STORE, JSON.stringify(next));
    else localStorage.removeItem(STORE);
  } catch {
    /* mode privat: sesi tetap hidup di memori selama tab terbuka */
  }
  listeners.forEach((listener) => listener(session));
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSession = () => session;
export const getUser = () => session?.user || null;

function userFrom(user = {}) {
  const email = user.email || "";
  const role = user.role || user.app_metadata?.role || "pegawai";
  const name = user.name || user.user_metadata?.full_name || email.split("@")[0] || "Pegawai";
  return {
    id: user.id || "",
    email,
    name,
    nrp: user.nrp || user.user_metadata?.nrp || "",
    unit: user.unit || user.user_metadata?.unit || "",
    role,
    isAdmin: MANAGER_ROLES.includes(role),
  };
}

/**
 * JWT hanya datang dari header `Set-Auth-Jwt`. Body `{ token }` Better Auth
 * adalah session token (bukan JWT) — jangan dipakai sebagai accessToken.
 */
function jwtFrom(headers) {
  return headers?.get?.("set-auth-jwt") || "";
}

async function request(path, { body, method = "POST" } = {}) {
  // Guard: tanpa base URL Auth yang valid, fetch(`${BASE}${path}`) akan
  // menjadi path RELATIF ke origin aplikasi (404 membingungkan). Gagal di
  // sini dengan pesan jelas; `code: "OFFLINE"` diteruskan mentah oleh
  // pemanggil tanpa dibungkus pesan generik.
  if (!neonAuthConfigured) {
    const error = new Error(
      "Autentikasi belum dikonfigurasi (VITE_NEON_URL kosong atau tidak valid). Hubungi admin IT."
    );
    error.code = "OFFLINE";
    throw error;
  }
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Tidak dapat menghubungi server autentikasi. Periksa koneksi Anda.");
  }
  const text = await response.text().catch(() => "");
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  if (!response.ok) {
    const message = data?.message || data?.error || `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return { data, headers: response.headers };
}

/** JWT kedaluwarsa? Baca klaim exp tanpa verifikasi (hanya untuk refresh). */
function jwtExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return Number(payload.exp || 0) * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/** Perbarui JWT dari cookie sesi (GET /get-session). */
export async function refreshSession(force = false) {
  if (!session) return null;
  if (!force && session.accessToken && !jwtExpired(session.accessToken)) return session;
  if (refreshing) return refreshing;

  refreshing = (async () => {
    try {
      const { data, headers } = await request("/get-session", { method: "GET" });
      if (!data?.session) {
        persist(null);
        return null;
      }
      const jwt = jwtFrom(headers);
      persist({
        accessToken: jwt || "",
        refreshToken: data.session.token || "",
        user: userFrom(data.user || session.user),
      });
      return session;
    } catch {
      persist(null);
      return null;
    } finally {
      refreshing = null;
    }
  })();

  return refreshing;
}

/** Token untuk header Authorization Data API; null bila belum masuk. */
export async function accessToken() {
  if (!session) return null;
  const fresh = await refreshSession();
  return fresh?.accessToken || null;
}

export async function signIn(email = "", password = "") {
  if (!email.trim() || !password) throw new Error("Email dan kata sandi wajib diisi.");

  try {
    const { data, headers } = await request("/sign-in/email", {
      body: { email: email.trim(), password },
    });
    persist({
      accessToken: jwtFrom(headers),
      refreshToken: data?.token || "",
      user: userFrom(data?.user || {}),
    });
    // JWT untuk Data API diambil dari get-session (header Set-Auth-Jwt).
    await refreshSession(true);
    return session;
  } catch (error) {
    if (error.code === "OFFLINE") throw error;
    if (/invalid|credential|password/i.test(error.message) || error.status === 401) {
      throw new Error("Email atau kata sandi tidak sesuai.");
    }
    throw new Error(`Gagal masuk: ${error.message}`);
  }
}

const RESET_PATH = "/atur-ulang-sandi";

/**
 * Minta tautan atur ulang kata sandi.
 * Balasan selalu sama untuk menjaga agar alamat tidak bisa ditebak.
 */
export async function requestPasswordReset(email = "") {
  if (!email.trim()) throw new Error("Masukkan email dinas Anda.");

  try {
    // Path Neon Auth adalah /request-password-reset (bukan /forget-password
    // ala Better Auth umum — itu 404 di Neon). Balasan 200 seragam untuk
    // email terdaftar/tidak, sesuai janji anti-enumerasi di LupaSandiPage.
    await request("/request-password-reset", {
      body: { email: email.trim(), redirectTo: `${window.location.origin}${RESET_PATH}` },
    });
  } catch (error) {
    if (error.code === "OFFLINE") throw error;
    // Server menjawab 400 VALIDATION_ERROR untuk alamat rusak.
    if (error.status === 400 || error.status === 422) {
      throw new Error("Format email belum benar. Periksa kembali alamat email dinas Anda.");
    }
    if (error.status === 429) {
      throw new Error("Terlalu banyak permintaan atur ulang. Tunggu beberapa menit lalu coba lagi.");
    }
    throw new Error("Tautan atur ulang belum dapat dikirim. Periksa koneksi lalu coba lagi.");
  }
}

/** Baca token dari tautan email (?token=… atau #access_token=… lama). */
export function recoveryFromUrl(url = window.location.href) {
  const parsed = new URL(url);
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  const pick = (key) => hash.get(key) || parsed.searchParams.get(key) || "";
  return {
    token: pick("token") || pick("access_token"),
    refreshToken: pick("refresh_token"),
    expiresAt: Number(pick("expires_at") || 0) * 1000 || Date.now() + 3600 * 1000,
    expired: pick("error_code") === "otp_expired",
  };
}

/** Simpan kata sandi baru memakai token dari tautan email. */
export async function updatePassword(password = "", recovery = {}) {
  if (!recovery.token) throw new Error("Tautan atur ulang tidak valid. Minta tautan baru.");
  if (password.length < 8) throw new Error("Kata sandi minimal 8 karakter.");

  try {
    const { data } = await request("/reset-password", {
      body: { newPassword: password, token: recovery.token },
    });
    if (data?.user) {
      persist({
        accessToken: recovery.token,
        refreshToken: "",
        user: userFrom(data.user),
      });
      await refreshSession(true);
    }
    return session;
  } catch (error) {
    if (error.code === "OFFLINE") throw error;
    if (error.status === 401 || /jwt|token|expired|invalid/i.test(error.message)) {
      throw new Error("Tautan atur ulang sudah kedaluwarsa atau sudah dipakai. Minta tautan baru.");
    }
    if (error.status === 422) {
      throw new Error("Kata sandi belum memenuhi syarat. Gunakan minimal 8 karakter dengan huruf dan angka.");
    }
    throw new Error("Kata sandi belum dapat disimpan. Coba lagi beberapa saat lagi.");
  }
}

export async function signOut() {
  persist(null);
  if (!BASE) return;
  try {
    await request("/sign-out", { body: {} });
  } catch {
    /* sesi lokal sudah dihapus; token server akan kedaluwarsa sendiri */
  }
}
