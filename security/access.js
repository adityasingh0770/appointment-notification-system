// Small single-clinic access layer. Only hashes of bearer credentials are saved.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { randomBytes, randomInt, createHash, timingSafeEqual } from "node:crypto";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { dataUrl } from "../api/v1/appointments/rules.js";
import { publicBaseUrl } from "../config/public-url.js";

export const accessFile = fileURLToPath(dataUrl) + ".access.json";
export const hashToken = token => createHash("sha256").update(String(token)).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
const pin = process.env.STAFF_PIN || String(randomInt(100000, 1000000));
const pinHash = Buffer.from(hashToken(pin), "hex");
let saved = { sessions: [], pairings: [] };
const attempts = new Map();

export function initializeAccess() {
    if (fs.existsSync(accessFile)) saved = JSON.parse(fs.readFileSync(accessFile, "utf8"));
    if (!process.env.STAFF_PIN) console.log(`Staff sign-in PIN for this server run: ${pin}`);
}

function persist() {
    const now = Date.now();
    saved.sessions = saved.sessions.filter(s => s.expiresAt > now);
    saved.pairings = saved.pairings.filter(s => s.expiresAt > now);
    const temporary = `${accessFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(saved, null, 2) + "\n", { mode: 0o600 });
    fs.renameSync(temporary, accessFile);
}

function setSession(c, role) {
    const token = newToken();
    const seconds = role === "staff" ? 8 * 3600 : 30 * 24 * 3600;
    saved.sessions.push({ hash: hashToken(token), role, expiresAt: Date.now() + seconds * 1000 });
    persist();
    setCookie(c, `clinic_${role}`, token, {
        httpOnly: true, sameSite: "Strict", path: "/", maxAge: seconds,
        secure: new URL(publicBaseUrl() || c.req.url).protocol === "https:"
    });
}

export function sessionByHash(hash, role) {
    return saved.sessions.find(s => s.hash === hash && s.role === role && s.expiresAt > Date.now());
}

export function sessionFromCookies(cookies = "", role = "staff") {
    const value = cookies.split(";").map(part => part.trim()).find(part => part.startsWith(`clinic_${role}=`));
    if (!value) return null;
    return sessionByHash(hashToken(value.slice(value.indexOf("=") + 1)), role) ?? null;
}

export const staffSession = c => sessionFromCookies(c.req.header("Cookie"));
export const displaySession = c => staffSession(c) || sessionFromCookies(c.req.header("Cookie"), "display");
export async function staffOnly(c, next) {
    if (!staffSession(c)) return c.json({ error: "Sign in with the staff PIN to continue." }, 401);
    await next();
}

export function login(c, body) {
    const key = c.env?.incoming?.socket?.remoteAddress ?? "local";
    const previous = attempts.get(key);
    const entry = previous && Date.now() - previous.start < 60000 ? previous : { start: Date.now(), count: 0 };
    if (entry.count >= 5) return c.json({ error: "Too many sign-in attempts. Try again in a minute." }, 429);
    const supplied = Buffer.from(hashToken(typeof body?.pin === "string" ? body.pin : ""), "hex");
    if (!timingSafeEqual(pinHash, supplied)) {
        entry.count++;
        attempts.set(key, entry);
        return c.json({ error: "The staff PIN is incorrect." }, 401);
    }
    attempts.delete(key);
    setSession(c, "staff");
    return c.json({ authenticated: true });
}

export function logout(c) {
    const token = getCookie(c, "clinic_staff");
    saved.sessions = saved.sessions.filter(s => s.hash !== hashToken(token ?? ""));
    persist();
    deleteCookie(c, "clinic_staff", { path: "/" });
    return c.json({ authenticated: false });
}

export function createPairing() {
    const token = newToken();
    const expiresAt = Date.now() + 5 * 60000;
    saved.pairings.push({ hash: hashToken(token), expiresAt });
    persist();
    return { token, expiresAt: new Date(expiresAt).toISOString() };
}

export function pairDisplay(c, token) {
    const pairing = saved.pairings.find(p => p.hash === hashToken(token ?? "") && p.expiresAt > Date.now());
    if (!pairing) return c.json({ error: "This pairing link expired or was already used. Create another from the doctor console." }, 401);
    saved.pairings = saved.pairings.filter(p => p !== pairing);
    setSession(c, "display");
    return c.json({ paired: true });
}
