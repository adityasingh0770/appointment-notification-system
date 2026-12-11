import test from "node:test";
import assert from "node:assert/strict";
import { createCallTracker } from "../public/display/call-tracker.js";

const firstCall = "2026-12-12T10:00:00.000Z";
const secondCall = "2026-12-12T10:01:00.000Z";
const recall = "2026-12-12T10:02:00.000Z";
const patient = (id, calledAt = null, status = calledAt ? "Called" : "Waiting") => ({
    id, appointmentNo: id, patientName: `Patient ${id}`, calledAt, status
});
const snapshot = (appointments, current = null) => ({ appointments, current });

test("refresh restores all existing calls silently, including a hidden older call", () => {
    const track = createCallTracker();
    const a = patient(1, firstCall);
    const b = patient(2, secondCall);
    assert.equal(track(snapshot([a, b], b)).announce, false);
    assert.deepEqual(track(snapshot([a, { ...b, status: "Completed" }], a)), {
        changed: true, announce: false
    });
});

test("a new call announces once; duplicate snapshots and patient edits stay silent", () => {
    const track = createCallTracker();
    const a = patient(1, firstCall);
    track(snapshot([patient(1)]));
    assert.deepEqual(track(snapshot([a], a)), { changed: true, announce: true });
    assert.deepEqual(track(snapshot([a], a)), { changed: false, announce: false });
    const edited = { ...a, patientName: "Updated name" };
    assert.equal(track(snapshot([edited, patient(2)], edited)).announce, false);
});

test("a recall announces again even when the patient has not changed", () => {
    const track = createCallTracker();
    const a = patient(1, firstCall);
    track(snapshot([a], a));
    const recalled = { ...a, calledAt: recall };
    assert.deepEqual(track(snapshot([recalled], recalled)), { changed: true, announce: true });
    assert.equal(track(snapshot([recalled], recalled)).announce, false);
});

for (const action of ["complete", "skip", "delete"]) {
    test(`${action} of the latest patient does not announce an older call again`, () => {
        const track = createCallTracker();
        const a = patient(1, firstCall);
        const b = patient(2, secondCall);
        track(snapshot([a, patient(2)], a));
        assert.equal(track(snapshot([a, b], b)).announce, true);
        const rows = action === "delete" ? [a] : [a, {
            ...b,
            status: action === "complete" ? "Completed" : "Waiting",
            calledAt: action === "skip" ? null : b.calledAt
        }];
        assert.deepEqual(track(snapshot(rows, a)), { changed: true, announce: false });
    });
}

test("completion cancels the current call; calling that patient again announces", () => {
    const track = createCallTracker();
    const a = patient(1, firstCall);
    track(snapshot([a], a));
    assert.deepEqual(track(snapshot([{ ...a, status: "Completed" }])), {
        changed: true, announce: false
    });
    const calledAgain = { ...a, calledAt: recall };
    assert.equal(track(snapshot([calledAgain], calledAgain)).announce, true);
});

test("reconnection does not repeat a known call but announces a newly received call", () => {
    const track = createCallTracker();
    const a = patient(1, firstCall);
    track(snapshot([a], a));
    assert.equal(track({ ...snapshot([a], a), cause: "connect" }).announce, false);
    const b = patient(2, secondCall);
    assert.equal(track({ ...snapshot([a, b], b), cause: "connect" }).announce, true);
});

function replaceGlobal(t, name, value) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, name, previous);
        else delete globalThis[name];
    });
}

let fixtureId = 0;

// Exercise the real notification module with fake audio hardware and a controlled
// timer queue. Tests do not need speakers, installed voices or one-second waits.
async function soundFixture(t) {
    const notify = await import(`../public/display/notify.js?test=${fixtureId++}`);
    const pending = new Map();
    const spoken = [];
    const oscillators = [];
    let activeSpeech = [];
    let timerId = 0;

    t.mock.method(globalThis, "setTimeout", fn => {
        pending.set(++timerId, fn);
        return timerId;
    });
    t.mock.method(globalThis, "clearTimeout", id => pending.delete(id));
    replaceGlobal(t, "window", {
        speechSynthesis: {
            getVoices: () => [],
            cancel: () => { activeSpeech = []; },
            speak: utterance => { spoken.push(utterance); activeSpeech.push(utterance); }
        }
    });
    replaceGlobal(t, "SpeechSynthesisUtterance", class {
        constructor(text) { this.text = text; }
    });
    replaceGlobal(t, "AudioContext", class {
        currentTime = 0;
        destination = {};
        resume() { return Promise.resolve(); }
        createOscillator() {
            const oscillator = {
                frequency: {}, stops: [], disconnected: false,
                connect: target => target,
                start() {},
                stop(time) { this.stops.push(time); },
                disconnect() { this.disconnected = true; }
            };
            oscillators.push(oscillator);
            return oscillator;
        }
        createGain() {
            return {
                gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                connect: target => target,
                disconnect() {}
            };
        }
    });

    return {
        notify, pending, spoken, oscillators,
        activeSpeech: () => activeSpeech,
        flushSpeech: () => {
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) callback();
        }
    };
}

test("notifications stay silent until sound is enabled", async t => {
    const f = await soundFixture(t);
    f.notify.announce(patient(1, firstCall));
    assert.equal(f.pending.size, 0);
    assert.equal(f.oscillators.length, 0);
    assert.equal(f.spoken.length, 0);
});

test("muting cancels delayed speech and stops the chime immediately", async t => {
    const f = await soundFixture(t);
    f.notify.enableSound();
    f.notify.announce(patient(1, firstCall));
    assert.equal(f.pending.size, 1);
    f.notify.disableSound();
    assert.equal(f.pending.size, 0);
    assert.ok(f.oscillators.every(o => o.disconnected && o.stops.at(-1) === undefined));
    f.notify.enableSound();
    f.flushSpeech();
    assert.equal(f.spoken.length, 0, "unmuting must not replay a cancelled call");
});

test("a newer call replaces pending speech and the previous chime", async t => {
    const f = await soundFixture(t);
    f.notify.enableSound();
    f.notify.announce(patient(1, firstCall));
    f.notify.announce(patient(2, secondCall));
    assert.equal(f.pending.size, 1);
    assert.ok(f.oscillators.slice(0, 2).every(o => o.disconnected));
    f.flushSpeech();
    assert.equal(f.spoken.length, 1);
    assert.match(f.spoken[0].text, /Appointment number 2\. Patient 2/);
});

test("a changed or completed call can cancel pending and active speech", async t => {
    const f = await soundFixture(t);
    f.notify.enableSound();
    f.notify.announce(patient(1, firstCall));
    f.notify.cancelAnnouncement();
    f.flushSpeech();
    assert.equal(f.spoken.length, 0);
    f.notify.announce(patient(2, secondCall));
    f.flushSpeech();
    assert.equal(f.activeSpeech().length, 1);
    f.notify.cancelAnnouncement();
    assert.equal(f.activeSpeech().length, 0);
    assert.equal(f.notify.isSoundEnabled(), true, "cancellation does not mute later calls");
});

test("English and Hindi announcements still use the available Hindi voice", async t => {
    const f = await soundFixture(t);
    const voice = { lang: "hi-IN", name: "Test Hindi" };
    window.speechSynthesis.getVoices = () => [voice];
    f.notify.enableSound();
    f.notify.setHindi(true);
    f.notify.announce(patient(1, firstCall));
    f.flushSpeech();
    assert.deepEqual(f.spoken.map(utterance => utterance.lang), ["en-IN", "hi-IN"]);
    assert.equal(f.spoken[1].voice, voice);
});
