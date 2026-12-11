// Turns the state into HTML. Buttons carry .ks-control + data-action/data-id;
// actions.js identifies them with dom-primitive-controller.
//
// The screen is re-rendered on every live update, so animations are only added
// to what actually changed (a new row, a new status, a new call, a new count).
import { escapeHtml, formatTime } from "../js/shared/format.js";

let firstRender = true;
const lastStatusById = new Map();   // id -> status at the previous render
let lastCallKey = null;             // id|calledAt of the previous "now serving"
const lastStats = {};

const button = (action, id, label, variant) =>
    `<button type="button" class="btn btn-sm ${variant} ks-control" data-action="${action}" data-id="${id}">${label}</button>`;

function rowActions(item) {
    const parts = [];
    if (item.status === "Waiting") parts.push(button("call", item.id, "Call", "btn-call"));
    if (item.status === "Called") {
        parts.push(button("recall", item.id, "Recall", "btn-secondary"));
        parts.push(button("complete", item.id, "Complete", "btn-complete"));
    }
    if (item.status === "Completed") parts.push(button("call", item.id, "Call again", "btn-secondary"));
    parts.push(button("delete", item.id, "Delete", "btn-danger-ghost"));
    return parts.join("");
}

function rowClass(item, state) {
    const classes = [];
    if (state.current?.id === item.id) classes.push("is-current");
    if (!firstRender) {
        const previous = lastStatusById.get(item.id);
        if (previous === undefined) classes.push("row-new");
        else if (previous !== item.status) classes.push("row-updated");
    }
    return classes.join(" ");
}

function renderRows(state) {
    const tbody = document.getElementById("appointmentRows");
    const rows = state.filter === "All"
        ? state.appointments
        : state.appointments.filter(a => a.status === state.filter);

    if (rows.length === 0) {
        const message = state.appointments.length === 0
            ? "No appointments yet. Register a patient to get started."
            : `No ${state.filter.toLowerCase()} appointments.`;
        tbody.innerHTML = `<tr><td colspan="7" class="muted center">${message}</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map(item => `
        <tr class="${rowClass(item, state)}">
          <td class="appt-no">#${item.appointmentNo}</td>
          <td>${escapeHtml(item.patientName)}</td>
          <td class="mono">${escapeHtml(item.mobileNumber)}</td>
          <td><span class="badge badge-${item.status.toLowerCase()}">${item.status}</span></td>
          <td>${formatTime(item.createdAt)}</td>
          <td>${formatTime(item.calledAt)}</td>
          <td class="actions-col">${rowActions(item)}</td>
        </tr>`).join("");
}

function renderNowServing(state) {
    const box = document.getElementById("nowServing");
    const current = state.current;
    const callKey = current ? `${current.id}|${current.calledAt}` : null;
    const animate = !firstRender && callKey && callKey !== lastCallKey ? " pop" : "";
    lastCallKey = callKey;

    if (!current) {
        box.innerHTML = `
          <div class="empty-state">
            <span class="empty-icon">🩺</span>
            <span>No appointment called yet.<br>Call the next patient when you're ready.</span>
          </div>`;
    } else {
        box.innerHTML = `
          <div class="now-number${animate}">#${current.appointmentNo}</div>
          <div class="now-name${animate}">${escapeHtml(current.patientName)}</div>
          <div class="muted">Called at ${formatTime(current.calledAt)}</div>
          <div class="now-buttons">
            ${button("recall", current.id, "Recall", "btn-secondary")}
            ${button("complete", current.id, "Mark completed", "btn-complete")}
          </div>`;
    }

    const waiting = state.appointments.filter(a => a.status === "Waiting");
    const next = document.getElementById("callNextButton");
    next.disabled = waiting.length === 0;
    next.textContent = waiting.length
        ? `Call next waiting (#${waiting[0].appointmentNo})`
        : "No one waiting";
}

function renderStats(state) {
    for (const [status, elementId] of [["Waiting", "statWaiting"], ["Called", "statCalled"], ["Completed", "statCompleted"]]) {
        const value = state.appointments.filter(a => a.status === status).length;
        const el = document.getElementById(elementId);
        el.textContent = value;
        if (!firstRender && lastStats[status] !== value) {
            el.classList.remove("bump");
            void el.offsetWidth; // restart the animation
            el.classList.add("bump");
        }
        lastStats[status] = value;
    }
}

export function render(state) {
    renderRows(state);
    renderNowServing(state);
    renderStats(state);

    lastStatusById.clear();
    for (const item of state.appointments) lastStatusById.set(item.id, item.status);
    firstRender = false;
}
