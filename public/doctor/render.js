// Turns the state into HTML. Buttons carry .ks-control + data-action/data-id;
// actions.js identifies them with dom-primitive-controller.
//
// The screen is re-rendered on every live update, so animations are only added
// to what actually changed (a new row, a new status, a new call, a new count).
import { escapeHtml, formatTime } from "../js/shared/format.js";
import { formatEta } from "../js/shared/queue.js";
import { renderDelivery, renderActivity } from "./operations.js";
import { priorityReasons } from "../js/shared/patient-priority.js";

let firstRender = true;
const lastStatusById = new Map();   // id -> status at the previous render
let lastCallKey = null;             // id|calledAt of the previous "now serving"
const lastStats = {};

const button = (action, id, label, variant) =>
    `<button type="button" class="btn btn-sm ${variant} ks-control" data-action="${action}" data-id="${id}">${label}</button>`;

function rowActions(item, expanded = false) {
    const parts = [], more = [];
    if (item.status === "Waiting") parts.push(button("call", item.id, "Call", "btn-call"));
    if (item.status === "Called") {
        more.push(button("recall", item.id, "Recall", "btn-secondary"));
        more.push(button("skip", item.id, "Skip", "btn-secondary"));
        parts.push(button("complete", item.id, "Complete", "btn-complete"));
    }
    if (item.status === "Completed") parts.push(button("call", item.id, "Call again", "btn-secondary"));
    more.push(button("ticket", item.id, item.ticketActive ? "Replace ticket" : "QR ticket", "btn-secondary"));
    more.push(button("delete", item.id, "Delete", "btn-danger-ghost"));
    return `<div class="row-actions">${parts.join("")}<details class="row-more" data-appointment-id="${item.id}" ${expanded ? "open" : ""}><summary aria-label="More actions for appointment ${item.appointmentNo}">More</summary><div class="row-menu">${more.join("")}</div></details></div>`;
}

/** Small tags after the name: priority star, number of times skipped. */
function patientTags(item) {
    let tags = "";
    for (const reason of priorityReasons(item)) tags += ` <span class="tag ${reason === "Emergency" ? "tag-emergency" : "tag-priority"}">${escapeHtml(reason)}</span>`;
    if (item.skipCount) tags += ` <span class="tag tag-skipped" title="Did not come when called">Skipped ×${item.skipCount}</span>`;
    return tags;
}

function waitCell(place) {
    if (!place) return `<span class="muted">—</span>`;
    return `<span class="queue-pos">${place.position === 1 ? "Next" : `#${place.position} in line`}</span>
            <span class="muted">${formatEta(place.etaMinutes)}</span>`;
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
    const expanded = new Set([...tbody.querySelectorAll(".row-more[open]")].map(menu => menu.dataset.appointmentId));
    const rows = state.filter === "All"
        ? state.appointments
        : state.appointments.filter(a => a.status === state.filter);

    if (rows.length === 0) {
        const message = state.appointments.length === 0
            ? "No appointments yet. Register a patient to get started."
            : `No ${state.filter.toLowerCase()} appointments.`;
        tbody.innerHTML = `<tr class="empty-row"><td colspan="5" class="muted center">${message}</td></tr>`;
        return;
    }

    const queueById = new Map(state.queue.map(q => [q.id, q]));
    tbody.innerHTML = rows.map(item => `
        <tr class="${rowClass(item, state)}">
          <td class="appt-no">#${item.appointmentNo}</td>
          <td class="patient-cell"><strong>${escapeHtml(item.patientName)}</strong>
            <span class="patient-meta">${item.age != null ? `${item.age} years · ` : ""}${item.gender ? `${escapeHtml(item.gender)} · ` : ""}${escapeHtml(item.mobileNumber)}</span>
            <span class="patient-tags">${patientTags(item)}</span></td>
          <td class="status-cell"><span class="badge badge-${item.status.toLowerCase()}">${item.status}</span></td>
          <td class="wait-cell">${waitCell(queueById.get(item.id))}</td>
          <td class="actions-col">${rowActions(item, expanded.has(String(item.id)))}</td>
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
          <div class="now-name${animate}">${escapeHtml(current.patientName)}${patientTags(current)}</div>
          <div class="muted">Called at ${formatTime(current.calledAt)}</div>
          <div class="now-buttons">
            ${button("recall", current.id, "Recall", "btn-secondary")}
            ${button("skip", current.id, "Skip (no-show)", "btn-secondary")}
            ${button("complete", current.id, "Mark completed", "btn-complete")}
          </div>`;
    }

    const first = state.queue[0];
    const next = document.getElementById("callNextButton");
    next.disabled = !first;
    next.textContent = first
        ? `Call next: #${first.appointmentNo}${first.priority ? " ★" : ""}`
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
    document.getElementById("statConsult").textContent =
        state.consultMinutes ? `${state.consultMinutes} min` : "—";
}

export function render(state) {
    renderRows(state);
    renderNowServing(state);
    renderStats(state);
    renderDelivery(state.delivery);
    renderActivity(state.activity);

    lastStatusById.clear();
    for (const item of state.appointments) lastStatusById.set(item.id, item.status);
    firstRender = false;
}
