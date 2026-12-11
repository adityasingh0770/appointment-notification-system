// Turns the state into HTML. Buttons carry .ks-control + data-action/data-id;
// actions.js identifies them with dom-primitive-controller.
import { escapeHtml, formatTime } from "../js/shared/format.js";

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
        <tr class="${state.current?.id === item.id ? "is-current" : ""}">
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
    if (!current) {
        box.innerHTML = `<p class="muted">No appointment called yet.</p>`;
    } else {
        box.innerHTML = `
          <div class="now-number">#${current.appointmentNo}</div>
          <div class="now-name">${escapeHtml(current.patientName)}</div>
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
    const count = status => state.appointments.filter(a => a.status === status).length;
    document.getElementById("statWaiting").textContent = count("Waiting");
    document.getElementById("statCalled").textContent = count("Called");
    document.getElementById("statCompleted").textContent = count("Completed");
}

export function render(state) {
    renderRows(state);
    renderNowServing(state);
    renderStats(state);
}
