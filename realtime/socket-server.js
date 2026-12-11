import {WebSocketServer} from "ws";
import {buildSnapshot} from "./snapshot.js";

let wss = null;

/**
 * Attaches a WebSocket server at /ws to the Node HTTP server that
 * @hono/node-server's serve() returns. Every client gets the full state on
 * connect, so a refreshed or newly opened screen recovers immediately.
 */
export function attachRealtime(httpServer) {
    wss = new WebSocketServer({ server: httpServer, path: "/ws" });

    wss.on("connection", async (socket) => {
        socket.isAlive = true;
        socket.on("pong", () => { socket.isAlive = true; });
        socket.on("message", (raw) => handleClientMessage(socket, raw));
        send(socket, await buildSnapshot("connect"));
    });

    // Heartbeat: drop dead connections (e.g. a TV that went to sleep).
    const heartbeat = setInterval(() => {
        for (const socket of wss.clients) {
            if (!socket.isAlive) { socket.terminate(); continue; }
            socket.isAlive = false;
            socket.ping();
        }
    }, 30000);
    wss.on("close", () => clearInterval(heartbeat));

    return wss;
}

/** Clients only ever ask for a fresh copy of the state; all changes go through the REST API. */
async function handleClientMessage(socket, raw) {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }
    if (message?.type === "sync") send(socket, await buildSnapshot("sync"));
}

function send(socket, payload) {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
}

/** Sends the latest state to every connected screen. */
export async function broadcastSnapshot(cause) {
    if (!wss) return;
    const payload = await buildSnapshot(cause);
    for (const socket of wss.clients) send(socket, payload);
}

/**
 * Hono middleware: after any successful POST/PUT/DELETE on appointments,
 * push the new state to all screens. The CRUD handlers stay unaware of WebSockets.
 */
export async function broadcastAfterChange(c, next) {
    await next();
    if (c.req.method !== "GET" && c.res.ok) {
        const cause = { POST: "create", PUT: "update", DELETE: "delete" }[c.req.method] ?? "update";
        await broadcastSnapshot(cause);
    }
}
