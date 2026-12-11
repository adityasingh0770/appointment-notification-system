// End-to-end test: starts the real server on a spare port with a temporary
// JSON data file, then drives the REST API and listens on the WebSocket.
//   npm test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3987;
const BASE = `http://localhost:${PORT}/api/v1/appointments`;
const dataFile = path.join(os.tmpdir(), `appointments-test-${process.pid}.json`);
let server;

const json = (method, url, body) => fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
}).then(async res => ({ status: res.status, body: await res.json() }));

/** Opens a socket and resolves with a helper that waits for the next "state" message. */
function openSocket() {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
        const queue = [];
        const waiters = [];
        ws.on("message", raw => {
            const msg = JSON.parse(raw);
            const waiter = waiters.shift();
            waiter ? waiter(msg) : queue.push(msg);
        });
        ws.on("error", reject);
        ws.on("open", () => resolve({
            ws,
            next: () => queue.length ? Promise.resolve(queue.shift()) : new Promise(r => waiters.push(r))
        }));
    });
}

before(async () => {
    fs.writeFileSync(dataFile, "[]\n");
    server = spawn(process.execPath, ["app.js"], {
        cwd: root,
        env: { ...process.env, PORT: String(PORT), APPOINTMENTS_FILE: dataFile },
        stdio: ["ignore", "pipe", "inherit"]
    });
    await new Promise(resolve => server.stdout.on("data", d => { if (String(d).includes("running")) resolve(); }));
});

after(() => {
    server?.kill();
    fs.rmSync(dataFile, { force: true });
});

test("registers patients with sequential appointment numbers", async () => {
    const a = await json("POST", BASE, { patientName: "  Ramesh   Kumar ", mobileNumber: "98481 63021" });
    const b = await json("POST", BASE, { patientName: "Sunita", mobileNumber: "9848163022" });

    assert.equal(a.status, 201);
    assert.equal(a.body.appointmentNo, 1);
    assert.equal(a.body.patientName, "Ramesh Kumar");
    assert.equal(a.body.mobileNumber, "9848163021");
    assert.equal(a.body.status, "Waiting");
    assert.equal(b.body.appointmentNo, 2);

    const saved = JSON.parse(fs.readFileSync(dataFile, "utf8"));
    assert.equal(saved.length, 2, "appointments are written to the JSON file");
});

test("rejects invalid input", async () => {
    assert.equal((await json("POST", BASE, { patientName: "X", mobileNumber: "9848163021" })).status, 400);
    assert.equal((await json("POST", BASE, { patientName: "Valid Name", mobileNumber: "12345" })).status, 400);

    const [first] = (await json("GET", BASE)).body;
    assert.equal((await json("PUT", `${BASE}/${first.id}`, { status: "Bogus" })).status, 400);
    assert.equal((await json("PUT", `${BASE}/999`, { status: "Called" })).status, 404);
});

test("calling, recalling and completing broadcast the new state over WebSocket", async () => {
    const { ws, next } = await openSocket();
    const initial = await next();
    assert.equal(initial.type, "state");
    assert.equal(initial.cause, "connect");
    assert.equal(initial.current, null);

    const [first, second] = initial.appointments;

    await json("PUT", `${BASE}/${first.id}`, { status: "Called" });
    const called = await next();
    assert.equal(called.current.id, first.id);
    assert.ok(called.current.calledAt);

    await new Promise(r => setTimeout(r, 5));
    await json("PUT", `${BASE}/${first.id}`, { status: "Called" }); // recall
    const recalled = await next();
    assert.notEqual(recalled.current.calledAt, called.current.calledAt, "recall refreshes calledAt");

    await json("PUT", `${BASE}/${second.id}`, { status: "Called" });
    assert.equal((await next()).current.id, second.id, "latest call becomes current");

    await json("PUT", `${BASE}/${second.id}`, { status: "Completed" });
    const completed = await next();
    assert.equal(completed.current.id, first.id, "falls back to the other appointment still Called");
    assert.equal(completed.lastCalled.id, second.id);
    assert.ok(completed.appointments.find(a => a.id === second.id).completedAt);

    ws.close();
});

test("read and delete", async () => {
    const [first] = (await json("GET", BASE)).body;
    assert.equal((await json("GET", `${BASE}/${first.id}`)).body.id, first.id);
    assert.deepEqual((await json("DELETE", `${BASE}/${first.id}`)).body, { deleted: true });
    assert.equal((await json("GET", `${BASE}/${first.id}`)).status, 404);
});

test("serves both interfaces and only whitelisted vendor packages", async () => {
    assert.equal((await fetch(`http://localhost:${PORT}/doctor/`)).status, 200);
    assert.equal((await fetch(`http://localhost:${PORT}/display/`)).status, 200);
    assert.equal((await fetch(`http://localhost:${PORT}/vendor/ws-primitive-bindings/src/index.js`)).status, 200);
    assert.equal((await fetch(`http://localhost:${PORT}/vendor/ws/package.json`)).status, 404);
    assert.equal((await fetch(`http://localhost:${PORT}/vendor/@fontsource-variable/dm-sans/index.css`)).status, 200);
    assert.equal((await fetch(`http://localhost:${PORT}/vendor/@fontsource-variable/../ws/package.json`)).status, 404);
});
