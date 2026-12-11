import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import WebSocket from "ws";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = path.join(os.tmpdir(), `clinic-workflow-${process.pid}.json`);
const origin = "http://localhost:3988";
let server, cookie = "", sequence = 0;
const sockets = new Set();

async function request(method, route, body, session = cookie, extraHeaders = {}) {
    const response = await fetch(origin + route, {
        method, headers: { "Content-Type": "application/json", Cookie: session, ...extraHeaders },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(4000)
    });
    return { status: response.status, body: await response.json(), headers: response.headers };
}
const appointments = "/api/v1/appointments";
const create = async () => (await request("POST", appointments, { patientName: `Test Patient ${++sequence}`, mobileNumber: "9000000000" })).body;
const update = (id, body) => request("PUT", `${appointments}/${id}`, body);

async function start() {
    server = spawn(process.execPath, ["app.js"], {
        cwd: root, env: { ...process.env, PORT: "3988", APPOINTMENTS_FILE: file, STAFF_PIN: "workflow-test-pin" },
        stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    server.stdout.on("data", chunk => { output += chunk; });
    server.stderr.on("data", chunk => { output += chunk; });
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Server startup timed out: ${output}`)), 6000);
        server.stdout.on("data", chunk => { if (String(chunk).includes("running")) { clearTimeout(timer); resolve(); } });
        server.once("error", error => { clearTimeout(timer); reject(error); });
        server.once("exit", code => { clearTimeout(timer); reject(new Error(`Server exited ${code}: ${output}`)); });
    });
}

async function stop() {
    for (const ws of sockets) ws.terminate();
    sockets.clear();
    if (server && server.exitCode === null) {
        const exited = new Promise(resolve => server.once("exit", resolve));
        server.kill();
        await exited;
    }
}

function openSocket(role, session = cookie, params = {}) {
    return new Promise((resolve, reject) => {
        const query = new URLSearchParams({ role, ...params });
        const ws = new WebSocket(`${origin.replace("http", "ws")}/ws?${query}`, { headers: { Cookie: session } });
        sockets.add(ws);
        const messages = [], waiters = [];
        ws.on("error", reject);
        ws.on("close", () => sockets.delete(ws));
        ws.on("message", raw => {
            const message = JSON.parse(raw);
            const index = waiters.findIndex(w => w.match(message));
            if (index >= 0) { const waiter = waiters.splice(index, 1)[0]; clearTimeout(waiter.timer); waiter.resolve(message); }
            else messages.push(message);
        });
        ws.once("open", () => resolve({
            ws, messages,
            send: message => ws.send(JSON.stringify(message)),
            next: (type = "state", predicate = () => true) => {
                const match = message => message.type === type && predicate(message);
                const index = messages.findIndex(match);
                if (index >= 0) return Promise.resolve(messages.splice(index, 1)[0]);
                return new Promise((done, fail) => {
                    const waiter = { match, resolve: done };
                    waiter.timer = setTimeout(() => { waiters.splice(waiters.indexOf(waiter), 1); fail(new Error(`Timed out waiting for ${type}`)); }, 4000);
                    waiters.push(waiter);
                });
            }
        }));
    });
}

before(async () => {
    fs.writeFileSync(file, "[]\n");
    await start();
    const login = await request("POST", "/api/access/login", { pin: "workflow-test-pin" }, "");
    assert.equal(login.status, 200);
    cookie = login.headers.get("set-cookie").split(";")[0];
});
after(async () => {
    await stop();
    fs.rmSync(file, { force: true });
    fs.rmSync(file + ".access.json", { force: true });
});

test("staff records and full-state sockets require staff access", async () => {
    const health = await request("GET", "/healthz", undefined, "");
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, { status: "ok" });
    assert.equal((await request("GET", appointments, undefined, "")).status, 401);
    assert.equal((await request("GET", "/api/v1/activity", undefined, "")).status, 401);
    assert.equal((await request("POST", appointments, { patientName: "No Access", mobileNumber: "9000000000" }, "")).status, 401);
    await assert.rejects(openSocket("staff", ""), /401|403/);
    await assert.rejects(openSocket("display", ""), /401|403/);
    assert.equal((await request("POST", "/api/access/login", { pin: "wrong" }, "")).status, 401);
    assert.equal((await request("POST", appointments, {}, cookie, { Origin: "https://elsewhere.example" })).status, 403);
    assert.equal((await request("POST", "/api/access/login", { pin: "x".repeat(17000) }, "")).status, 413);
});

test("one-use pairing grants read-only display access with redacted snapshots", async () => {
    const patient = await create();
    const pairing = await request("POST", "/api/access/pairing");
    assert.equal(pairing.status, 200);
    const token = new URL(pairing.body.url).hash.slice(1);
    const paired = await request("POST", "/api/access/display", { token }, "");
    assert.equal(paired.status, 200);
    assert.match(paired.headers.get("set-cookie"), /HttpOnly/i);
    assert.match(paired.headers.get("set-cookie"), /SameSite=Strict/i);
    const displayCookie = paired.headers.get("set-cookie").split(";")[0];
    assert.equal((await request("POST", "/api/access/display", { token }, "")).status, 401);
    assert.equal((await request("GET", appointments, undefined, displayCookie)).status, 401);
    await assert.rejects(openSocket("staff", displayCookie), /401|403/);
    const display = await openSocket("display", displayCookie, { screen: "Reception" });
    const state = await display.next();
    assert.ok(state.appointments.some(a => a.id === patient.id));
    assert.ok(state.appointments.every(a => !Object.hasOwn(a, "mobileNumber") && !Object.hasOwn(a, "ticket") && !Object.hasOwn(a, "history")));
    assert.equal(state.activity, undefined);
    const closed = new Promise(resolve => display.ws.once("close", resolve));
    display.ws.close(); await closed;
    assert.equal(fs.readFileSync(file + ".access.json", "utf8").includes(token), false);
});

test("QR tickets save only token hashes and reveal only that patient's queue status", async () => {
    const patient = await create();
    const issued = await request("POST", `${appointments}/${patient.id}/ticket`);
    assert.equal(issued.status, 200);
    const token = new URL(issued.body.url).hash.slice(1);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.match(issued.body.qrDataUrl, /^data:image\/png;base64,/);
    const png = Buffer.from(issued.body.qrDataUrl.split(",")[1], "base64");
    assert.equal(png.readUInt32BE(16), 240);
    const storedText = fs.readFileSync(file, "utf8");
    assert.equal(storedText.includes(token), false);
    assert.match(JSON.parse(storedText).find(a => a.id === patient.id).ticket.hash, /^[a-f0-9]{64}$/);
    const headers = { Authorization: `Bearer ${token}` };
    const status = await request("GET", "/api/ticket/status", undefined, "", headers);
    assert.equal(status.status, 200);
    assert.equal(status.body.appointmentNo, patient.appointmentNo);
    for (const key of ["patientName", "mobileNumber", "appointments", "history", "queue", "id", "ticket"]) assert.equal(status.body[key], undefined);
    assert.equal(status.headers.get("cache-control"), "no-store");
    assert.equal((await request("GET", "/api/ticket/status", undefined, "")).status, 404);
    const patientSocket = await openSocket("ticket", "");
    patientSocket.send({ type: "subscribeTicket", token });
    assert.equal((await patientSocket.next("ticket")).appointmentNo, patient.appointmentNo);
    await update(patient.id, { status: "Called" });
    const called = await patientSocket.next("ticket", s => s.isCurrent);
    assert.equal(called.status, "Called");
    assert.equal(patientSocket.messages.some(m => m.type === "state"), false);
    assert.equal((await request("GET", `${appointments}/${patient.id}`)).body.ticket, undefined);
    await request("POST", `${appointments}/${patient.id}/ticket`);
    assert.equal((await patientSocket.next("ticket", s => !s.valid)).valid, false);
    assert.equal((await request("GET", "/api/ticket/status", undefined, "", headers)).status, 404);
});

test("unauthenticated ticket sockets never receive the clinic's full state", async () => {
    const socket = await openSocket("ticket", "");
    socket.send({ type: "sync" });
    socket.send({ type: "subscribeTicket", token: "invalid" });
    assert.equal((await socket.next("ticket")).valid, false);
    assert.equal(socket.messages.some(m => m.type === "state"), false);
});

test("undo restores status, preserves history and rejects a repeated undo", async () => {
    const patient = await create();
    const called = await update(patient.id, { status: "Called" });
    await update(patient.id, { status: "Completed" });
    const event = (await request("GET", "/api/v1/activity")).body.find(e => e.appointmentId === patient.id);
    assert.equal(event.action, "complete");
    assert.ok(event.undoUntil);
    const undone = await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision });
    assert.equal(undone.status, 200);
    assert.equal(undone.body.status, "Called");
    assert.equal(undone.body.calledAt, called.body.calledAt);
    assert.equal(undone.body.lastAction, "undo");
    assert.equal((await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision })).status, 409);
    const history = JSON.parse(fs.readFileSync(file, "utf8")).find(a => a.id === patient.id).history;
    assert.deepEqual(history.map(e => e.action), ["register", "call", "complete", "undo"]);
    assert.equal(history.at(-1).undoOf, event.id);
    const publicHistory = (await request("GET", "/api/v1/activity")).body;
    assert.ok(publicHistory.every(e => e.before === undefined && e.mobileNumber === undefined));
});

test("a later update prevents an old undo from overwriting another operator", async () => {
    const patient = await create();
    await update(patient.id, { status: "Called" });
    const event = (await request("GET", "/api/v1/activity")).body.find(e => e.appointmentId === patient.id);
    await update(patient.id, { patientName: "Corrected by another operator" });
    assert.equal((await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision })).status, 409);
    const row = (await request("GET", `${appointments}/${patient.id}`)).body;
    assert.equal(row.patientName, "Corrected by another operator");
    assert.equal(row.status, "Called");
});

test("skip and removal can be undone without reusing appointment numbers", async () => {
    const patient = await create();
    await update(patient.id, { status: "Called" });
    await update(patient.id, { skip: true });
    let event = (await request("GET", "/api/v1/activity")).body.find(e => e.appointmentId === patient.id);
    assert.equal(event.action, "skip");
    let undone = await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision });
    assert.equal(undone.body.status, "Called");
    assert.equal(undone.body.skipCount, undefined);
    await request("DELETE", `${appointments}/${patient.id}`);
    assert.equal((await request("GET", `${appointments}/${patient.id}`)).status, 404);
    const next = await create();
    assert.ok(next.appointmentNo > patient.appointmentNo);
    event = (await request("GET", "/api/v1/activity")).body.find(e => e.appointmentId === patient.id);
    undone = await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision });
    assert.equal(undone.status, 200);
    assert.equal((await request("GET", `${appointments}/${patient.id}`)).status, 200);
});

test("undoing removal restores an open patient ticket without reloading", async () => {
    const patient = await create();
    const issued = await request("POST", `${appointments}/${patient.id}/ticket`);
    const token = new URL(issued.body.url).hash.slice(1);
    const socket = await openSocket("ticket", "");
    socket.send({ type: "subscribeTicket", token });
    await socket.next("ticket");
    await request("DELETE", `${appointments}/${patient.id}`);
    assert.equal((await socket.next("ticket", s => !s.valid)).recoverable, true);
    const event = (await request("GET", "/api/v1/activity")).body.find(e => e.appointmentId === patient.id);
    await request("POST", `${appointments}/${patient.id}/undo`, { eventId: event.id, expectedRevision: event.revision });
    const restored = await socket.next("ticket", s => s.valid);
    assert.equal(restored.status, "Waiting");
    assert.equal(restored.appointmentNo, patient.appointmentNo);
    socket.ws.close();
});

test("two displays acknowledge independently, with stale receipts ignored after recall", async () => {
    const doctor = await openSocket("staff");
    await doctor.next();
    const first = await openSocket("display", cookie, { screen: "Lobby" });
    const second = await openSocket("display", cookie, { screen: "Hall B" });
    await first.next(); await second.next();
    const patient = await create();
    const called = (await update(patient.id, { status: "Called" })).body;
    await first.next("state", s => s.current?.callId === called.callId);
    await second.next("state", s => s.current?.callId === called.callId);
    const pending = await doctor.next("state", s => s.current?.callId === called.callId);
    assert.equal(pending.delivery.totalExpected, 2);
    assert.equal(pending.delivery.confirmed, 0);
    first.send({ type: "displayAck", callId: called.callId, soundEnabled: true });
    const one = await doctor.next("delivery", s => s.callId === called.callId && s.confirmed === 1);
    assert.equal(one.screens.find(s => s.label === "Lobby").soundEnabled, true);
    second.send({ type: "displayAck", callId: called.callId, soundEnabled: false });
    const both = await doctor.next("delivery", s => s.callId === called.callId && s.confirmed === 2);
    assert.ok(both.screens.every(s => s.latencyMs >= 0));
    const recalled = (await update(patient.id, { status: "Called" })).body;
    assert.notEqual(recalled.callId, called.callId);
    await first.next("state", s => s.current?.callId === recalled.callId);
    await second.next("state", s => s.current?.callId === recalled.callId);
    first.send({ type: "displayAck", callId: called.callId });
    second.send({ type: "displayAck", callId: recalled.callId });
    const report = await doctor.next("delivery", s => s.callId === recalled.callId && s.confirmed === 1);
    assert.equal(report.screens.find(s => s.label === "Lobby").confirmed, false);
    const closed = new Promise(resolve => first.ws.once("close", resolve));
    first.ws.close(); await closed;
    const offline = await doctor.next("delivery", s => s.callId === recalled.callId && s.online === 1);
    assert.equal(offline.totalExpected, 2);
    assert.equal(offline.screens.find(s => s.label === "Lobby").online, false);
    second.ws.close(); doctor.ws.close();
});

test("tickets, sessions and action history survive a server restart", async () => {
    const patient = await create();
    const issued = await request("POST", `${appointments}/${patient.id}/ticket`);
    const token = new URL(issued.body.url).hash.slice(1);
    await stop(); await start();
    assert.equal((await request("GET", `${appointments}/${patient.id}`)).status, 200);
    const status = await request("GET", "/api/ticket/status", undefined, "", { Authorization: `Bearer ${token}` });
    assert.equal(status.status, 200);
    assert.equal(status.body.appointmentNo, patient.appointmentNo);
    assert.ok((await request("GET", "/api/v1/activity")).body.some(e => e.appointmentId === patient.id && e.action === "register"));
});
