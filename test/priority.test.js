import test from "node:test";
import assert from "node:assert/strict";
import { orderWaiting } from "../public/js/shared/queue.js";
import { publicAppointment } from "../storage/appointments.js";
import { priorityLevel } from "../public/js/shared/patient-priority.js";
import { beforeImage, recordAction, undoAction } from "../api/v1/appointments/history.js";

const patient = (id, extra = {}) => ({ id, appointmentNo: id, patientName: "Demo Patient", mobileNumber: "9000000000",
    age: 30, gender: "Male", emergency: false, pregnant: false, status: "Waiting", createdAt: `2026-12-12T10:0${id}:00Z`, ...extra });

test("emergencies come first, seniors and pregnant patients share arrival order, and skips stay within their group", () => {
    const rows = [patient(1), patient(2, { gender: "Female", pregnant: true }), patient(3, { age: 60 }),
        patient(4, { emergency: true }), patient(5, { emergency: true }), patient(6, { age: 75 })];
    rows[3].requeuedAt = "2026-12-12T11:00:00Z";
    assert.deepEqual(orderWaiting(rows).map(a => a.id), [5, 4, 2, 3, 6, 1]);
    assert.equal(priorityLevel(patient(1, { age: 59 })), 0);
    assert.equal(priorityLevel(patient(1, { age: 60 })), 1);
});

test("display snapshots preserve queue order without disclosing demographic or condition fields", () => {
    const rows = [patient(1), patient(2, { age: 65 }), patient(3, { gender: "Female", pregnant: true }), patient(4, { emergency: true })];
    const display = rows.map(row => publicAppointment(row, { display: true }));
    assert.deepEqual(orderWaiting(display).map(a => a.id), orderWaiting(rows).map(a => a.id));
    assert.ok(display.every(row => ["age", "gender", "emergency", "pregnant", "mobileNumber"].every(field => !Object.hasOwn(row, field))));
});

test("undo restores demographic and priority changes, including history saved before these fields existed", () => {
    const row = patient(1, { gender: "Female", pregnant: true, priority: true });
    const before = beforeImage(row);
    Object.assign(row, { age: 70, gender: "Male", pregnant: false, emergency: true });
    const event = recordAction(row, "edit", before);
    assert.equal(undoAction(row, event.id, row.revision).row.pregnant, true);
    assert.equal(row.age, 30);
    assert.equal(row.emergency, false);
    assert.equal(priorityLevel(row), 1);
    const legacy = { id: 7, priority: true, status: "Waiting" };
    const old = recordAction(legacy, "edit", { status: "Waiting", priority: true });
    assert.equal(undoAction(legacy, old.id, legacy.revision).row.age, undefined);
    assert.equal(priorityLevel(legacy), 1);
});
