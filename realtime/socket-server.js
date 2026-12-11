import { randomUUID } from "node:crypto";
import { WebSocketServer } from "ws";
import { buildSnapshot, displaySnapshot } from "./snapshot.js";
import { DeliveryMonitor } from "./delivery-monitor.js";
import { readRows } from "../storage/appointments.js";
import { sessionFromCookies, sessionByHash, hashToken } from "../security/access.js";
import { ticketState } from "../tickets/service.js";
import { publicBaseUrl } from "../config/public-url.js";

let wss = null;
const delivery = new DeliveryMonitor();
const send = (socket, payload) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
};
const allowed = socket => socket.role === "ticket" || sessionByHash(socket.sessionHash, socket.sessionRole);

function broadcastDelivery() {
    if (!wss) return;
    for (const socket of wss.clients) {
        if (socket.role === "staff" && allowed(socket)) send(socket, delivery.report());
    }
}

async function sendState(socket, cause, rows, state) {
    if (!allowed(socket)) { socket.close(1008, "Session expired. Sign in or pair again."); return; }
    if (socket.role === "ticket") {
        if (!socket.ticketHash) return;
        const ticket = ticketState(rows, socket.ticketHash, cause);
        send(socket, ticket);
        if (!ticket.valid && !ticket.recoverable) socket.close(1008, "Ticket expired or removed");
    } else if (socket.role === "display") {
        delivery.sent(socket.screenId);
        send(socket, displaySnapshot(state));
    } else {
        send(socket, { ...state, delivery: delivery.report() });
    }
}

export function attachRealtime(httpServer) {
    wss = new WebSocketServer({
        server: httpServer, path: "/ws", maxPayload: 4096,
        verifyClient: ({ req }) => {
            const origins = [`http${req.socket.encrypted ? "s" : ""}://${req.headers.host}`];
            if (publicBaseUrl()) origins.push(publicBaseUrl());
            if (req.headers.origin && !origins.includes(req.headers.origin)) return false;
            const role = new URL(req.url, "http://local").searchParams.get("role") ?? "staff";
            if (role === "ticket") return true;
            const staff = sessionFromCookies(req.headers.cookie);
            return role === "staff" ? Boolean(staff) : role === "display" && Boolean(staff || sessionFromCookies(req.headers.cookie, "display"));
        }
    });

    wss.on("connection", async (socket, req) => {
        const params = new URL(req.url, "http://local").searchParams;
        socket.role = params.get("role") ?? "staff";
        socket.isAlive = true;
        socket.on("error", () => {});
        socket.on("pong", () => {
            socket.isAlive = true;
            if (socket.screenId) delivery.status(socket.screenId);
        });
        socket.on("message", raw => handleClientMessage(socket, raw).catch(() => socket.close(1011, "Unable to sync")));
        socket.on("close", () => {
            clearTimeout(socket.authTimer);
            if (socket.screenId) { delivery.disconnect(socket.screenId); broadcastDelivery(); }
        });
        if (socket.role === "ticket") {
            socket.authTimer = setTimeout(() => socket.close(1008, "Ticket required"), 5000);
            return;
        }
        const session = sessionFromCookies(req.headers.cookie) || sessionFromCookies(req.headers.cookie, "display");
        socket.sessionHash = session.hash;
        socket.sessionRole = session.role;
        if (socket.role === "display") {
            let id = params.get("screenId");
            if (!/^[a-zA-Z0-9_-]{8,80}$/.test(id ?? "") || delivery.screens.get(id)?.online) id = randomUUID();
            socket.screenId = id;
            delivery.connect(id, (params.get("screen") || "Waiting area").slice(0, 60));
            send(socket, { type: "welcome", screenId: id });
        }
        try {
            const rows = await readRows();
            const state = await buildSnapshot("connect", rows);
            delivery.setCurrent(state.current);
            await sendState(socket, "connect", rows, state);
            if (socket.role === "display") broadcastDelivery();
        } catch { socket.close(1011, "Unable to load appointments"); }
    });

    const heartbeat = setInterval(() => {
        for (const socket of wss.clients) {
            if (!socket.isAlive) { socket.terminate(); continue; }
            socket.isAlive = false;
            socket.ping();
        }
        broadcastDelivery();
    }, 15000);
    wss.on("close", () => clearInterval(heartbeat));
    return wss;
}

async function handleClientMessage(socket, raw) {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    if (socket.role === "ticket" && !socket.ticketHash) {
        if (message?.type !== "subscribeTicket" || typeof message.token !== "string" || message.token.length > 100) return;
        const rows = await readRows();
        const tokenHash = hashToken(message.token);
        const ticket = ticketState(rows, tokenHash, "connect");
        send(socket, ticket);
        clearTimeout(socket.authTimer);
        if (!ticket.valid && !ticket.recoverable) { socket.close(1008, "Ticket expired or removed"); return; }
        socket.ticketHash = tokenHash;
        return;
    }
    if (!allowed(socket)) { socket.close(1008, "Session expired"); return; }
    if (socket.role === "display" && message?.type === "displayAck") {
        if (delivery.acknowledge(socket.screenId, message.callId, message.soundEnabled)) broadcastDelivery();
    } else if (socket.role === "display" && message?.type === "displayStatus") {
        delivery.status(socket.screenId, message.soundEnabled);
        broadcastDelivery();
    } else if (message?.type === "sync") {
        const rows = await readRows();
        const state = await buildSnapshot("sync", rows);
        delivery.setCurrent(state.current);
        await sendState(socket, "sync", rows, state);
    }
}

export async function broadcastSnapshot(cause) {
    if (!wss) return;
    const rows = await readRows();
    const state = await buildSnapshot(cause, rows);
    delivery.setCurrent(state.current);
    for (const socket of wss.clients) await sendState(socket, cause, rows, state);
}

export async function broadcastAfterChange(c, next) {
    await next();
    if (c.req.method !== "GET" && c.res.ok) {
        const cause = c.req.path.endsWith("/undo") ? "undo"
            : { POST: "create", PUT: "update", DELETE: "delete" }[c.req.method] ?? "update";
        await broadcastSnapshot(cause);
    }
}
