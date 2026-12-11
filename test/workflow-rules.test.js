import test from "node:test";
import assert from "node:assert/strict";
import { DeliveryMonitor } from "../realtime/delivery-monitor.js";
import { beforeImage, recordAction, undoAction, activityFeed, UNDO_WINDOW_MS } from "../api/v1/appointments/history.js";
import { issueTicket, ticketState } from "../tickets/service.js";
import { hashToken } from "../security/tokens.js";
import { createCallTracker } from "../public/display/call-tracker.js";

const now = Date.parse("2026-12-12T10:00:00.000Z");
const row = id => ({ id, appointmentNo: id, patientName: "Private Name", mobileNumber: "9000000000",
    status: "Waiting", createdAt: new Date(now).toISOString(), calledAt: null, completedAt: null });

test("undo expires on the server and does not modify the appointment", () => {
    const patient = row(1);
    const before = beforeImage(patient);
    patient.status = "Called";
    const event = recordAction(patient, "call", before, { now });
    const original = structuredClone(patient);
    assert.equal(undoAction(patient, event.id, patient.revision, now + UNDO_WINDOW_MS + 1).status, 410);
    assert.deepEqual(patient, original);
    assert.equal(activityFeed([patient], now + UNDO_WINDOW_MS + 1)[0].undoUntil, null);
});

test("undo has no redo and keeps both original and reversal events", () => {
    const patient = row(1);
    recordAction(patient, "register", null, { now });
    const before = beforeImage(patient);
    patient.status = "Completed";
    const event = recordAction(patient, "complete", before, { now: now + 1 });
    assert.equal(undoAction(patient, event.id, patient.revision, now + 2).row.status, "Waiting");
    assert.equal(patient.history.length, 3);
    const reversal = patient.history.at(-1);
    assert.equal(undoAction(patient, reversal.id, patient.revision, now + 3).status, 409);
});

test("ticket credentials expire after 24 hours and a reissue revokes the previous token", () => {
    const patient = row(1);
    const token = issueTicket(patient, now);
    assert.equal(ticketState([patient], hashToken(token), "sync", now).valid, true);
    assert.equal(ticketState([patient], hashToken(token), "sync", now + 24 * 3600000).valid, false);
    issueTicket(patient, now + 1);
    assert.equal(ticketState([patient], hashToken(token), "sync", now + 2).valid, false);
});

test("receipts require a sent current call and duplicate acknowledgements are idempotent", () => {
    const monitor = new DeliveryMonitor();
    const current = { ...row(1), status: "Called", calledAt: new Date(now).toISOString(), callId: "first-call" };
    monitor.connect("lobby", "Lobby", now);
    monitor.connect("hall", "Hall B", now);
    monitor.setCurrent(current);
    assert.equal(monitor.acknowledge("lobby", "first-call", true, now + 1), false);
    monitor.sent("lobby", now + 2);
    assert.equal(monitor.acknowledge("lobby", "first-call", true, now + 10), true);
    assert.equal(monitor.acknowledge("lobby", "first-call", true, now + 11), false);
    assert.equal(monitor.report().confirmed, 1);
    assert.equal(monitor.report().screens[0].latencyMs, 8);
    monitor.setCurrent({ ...current, callId: "recalled" });
    monitor.sent("lobby", now + 20);
    assert.equal(monitor.acknowledge("lobby", "first-call", true, now + 21), false);
    assert.equal(monitor.report().confirmed, 0);
    monitor.disconnect("hall", now + 22);
    assert.equal(monitor.report().online, 1);
    assert.equal(monitor.report().totalExpected, 2);
});

test("undoing a recall restores the earlier call silently", () => {
    const tracker = createCallTracker();
    const first = { ...row(1), status: "Called", calledAt: new Date(now).toISOString(), callId: "first" };
    const recalled = { ...first, calledAt: new Date(now + 1).toISOString(), callId: "recall", lastAction: "recall" };
    tracker({ appointments: [first], current: first });
    assert.equal(tracker({ appointments: [recalled], current: recalled }).announce, true);
    const restored = { ...first, lastAction: "undo" };
    assert.deepEqual(tracker({ appointments: [restored], current: restored }), { changed: true, announce: false });
    assert.equal(tracker({ appointments: [restored], current: restored }).announce, false);
});

test("call IDs distinguish two genuine calls with the same timestamp", () => {
    const tracker = createCallTracker();
    const first = { ...row(1), status: "Called", calledAt: new Date(now).toISOString(), callId: "first" };
    tracker({ appointments: [first], current: first });
    const recalled = { ...first, callId: "second", lastAction: "recall" };
    assert.equal(tracker({ appointments: [recalled], current: recalled }).announce, true);
});
