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
    body: body === undefined ? undefined : JSON.stringify(method === "POST" && url === BASE ? { age: 30, gender: "Male", ...body } : body)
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

/** Latest snapshot from the server (asks for one with the client "sync" message). */
async function snapshot() {
    const { ws, next } = await openSocket();
    await next();                                   // the "connect" snapshot
    ws.send(JSON.stringify({ type: "sync" }));
    const state = await next();
    ws.close();
    return state;
}

test("priority patients are queued ahead of earlier registrations", async () => {
    assert.equal((await json("POST", BASE, { patientName: "Bad Flag", mobileNumber: "9000000001", priority: "yes" })).status, 400);

    const normal = (await json("POST", BASE, { patientName: "Normal Patient", mobileNumber: "9000000002" })).body;
    const urgent = (await json("POST", BASE, { patientName: "Senior Citizen", mobileNumber: "9000000003", age: 60 })).body;
    assert.equal(normal.priority, false);
    assert.equal(urgent.priority, true);

    const { queue } = await snapshot();
    assert.equal(queue[0].id, urgent.id, "priority patient is first");
    assert.equal(queue[0].position, 1);
    assert.ok(queue.findIndex(q => q.id === urgent.id) < queue.findIndex(q => q.id === normal.id));
});

test("validates age, gender, emergency and pregnancy and calculates priority on the server", async () => {
    const valid = { patientName: "Demo Patient", mobileNumber: "9000000000", age: 30, gender: "Female" };
    for (const invalid of [{ age: undefined }, { age: null }, { age: -1 }, { age: 121 }, { age: 60.5 }, { age: "60" },
        { gender: undefined }, { gender: "invalid" }, { emergency: "yes" }, { pregnant: 1 },
        { gender: "Male", pregnant: true }, { priority: true }, { priorityRank: 2 }]) {
        assert.equal((await json("POST", BASE, { ...valid, ...invalid })).status, 400, JSON.stringify(invalid));
    }
    const regular = (await json("POST", BASE, { ...valid, age: 59 })).body;
    const senior = (await json("POST", BASE, { ...valid, age: 60 })).body;
    const pregnant = (await json("POST", BASE, { ...valid, pregnant: true })).body;
    const emergency = (await json("POST", BASE, { ...valid, emergency: true })).body;
    assert.equal(regular.priority, false);
    assert.equal(senior.priority, true);
    assert.equal(pregnant.priority, true);
    assert.equal(emergency.priorityRank, 2);
    const { queue } = await snapshot();
    assert.equal(queue[0].id, emergency.id);
    assert.ok(queue.findIndex(a => a.id === senior.id) < queue.findIndex(a => a.id === regular.id));
    assert.ok(queue.findIndex(a => a.id === pregnant.id) < queue.findIndex(a => a.id === regular.id));
    const older = await json("PUT", `${BASE}/${regular.id}`, { age: 65 });
    assert.equal(older.body.priority, true);
    const younger = await json("PUT", `${BASE}/${regular.id}`, { age: 20 });
    assert.equal(younger.body.priority, false);
    assert.equal((await json("PUT", `${BASE}/${regular.id}`, { priority: true })).status, 400);
    const changedGender = await json("PUT", `${BASE}/${pregnant.id}`, { gender: "Male" });
    assert.equal(changedGender.body.pregnant, false);
    assert.equal(changedGender.body.priority, false);
    assert.equal((await json("PUT", `${BASE}/${pregnant.id}`, { pregnant: true })).status, 400);
});

test("skip sends a no-show to the back of the queue", async () => {
    const { queue: before } = await snapshot();
    const target = before.find(q => !q.priority);
    await json("PUT", `${BASE}/${target.id}`, { status: "Called" });

    const skipped = await json("PUT", `${BASE}/${target.id}`, { skip: true });
    assert.equal(skipped.status, 200);
    assert.equal(skipped.body.status, "Waiting", "status stays within Waiting / Called / Completed");
    assert.equal(skipped.body.calledAt, null);
    assert.equal(skipped.body.skipCount, 1);
    assert.ok(skipped.body.requeuedAt);

    const { queue: after } = await snapshot();
    assert.equal(after.at(-1).id, target.id, "skipped patient is last in line");

    assert.equal((await json("PUT", `${BASE}/${target.id}`, { skip: "no" })).status, 400);
    await json("PUT", `${BASE}/${target.id}`, { status: "Completed" });
    assert.equal((await json("PUT", `${BASE}/${target.id}`, { skip: true })).status, 409, "completed cannot be skipped");
});

test("wait estimates use the median consultation time", async () => {
    const at = minutesAgo => new Date(Date.now() - minutesAgo * 60000).toISOString();
    const row = (id, status, extra) => ({
        id, appointmentNo: id, patientName: `Patient ${id}`, mobileNumber: "9000000000", status,
        createdAt: at(120 - id), calledAt: null, completedAt: null, ...extra
    });
    // Consultations of 4, 6 and 20 minutes -> median 6. Patient 4 has been in for 2 minutes.
    fs.writeFileSync(dataFile, JSON.stringify([
        row(1, "Completed", { calledAt: at(60), completedAt: at(56) }),
        row(2, "Completed", { calledAt: at(50), completedAt: at(44) }),
        row(3, "Completed", { calledAt: at(40), completedAt: at(20) }),
        row(4, "Called", { calledAt: at(2) }),
        row(5, "Waiting"),
        row(6, "Waiting")
    ]));

    const state = await snapshot();
    assert.equal(state.consultMinutes, 6);
    assert.deepEqual(state.queue.map(q => [q.appointmentNo, q.position, q.etaMinutes]), [[5, 1, 4], [6, 2, 10]]);
});

test("wait estimates ignore sub-minute consultations and need 3 real ones", async () => {
    const { consultMinutes, DEFAULT_CONSULT_MINUTES } = await import("../public/js/shared/queue.js");
    const done = (start, seconds) => ({
        status: "Completed",
        calledAt: new Date(start).toISOString(),
        completedAt: new Date(start + seconds * 1000).toISOString()
    });
    const t = Date.parse("2026-12-12T10:00:00Z");
    // Clicked through in seconds (a demo or mis-click): not real consultations.
    assert.equal(consultMinutes([done(t, 3), done(t + 60000, 16), done(t + 120000, 40)]), DEFAULT_CONSULT_MINUTES);
    // Only two real ones: still the default.
    assert.equal(consultMinutes([done(t, 480), done(t + 600000, 540)]), DEFAULT_CONSULT_MINUTES);
    assert.equal(consultMinutes([done(t, 480), done(t + 600000, 540), done(t + 1200000, 600)]), 9);
});
