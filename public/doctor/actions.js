// Behaviour for the doctor console. bindings.json maps each DOM event to one of these.
import controlInstructions from "../js/shared/control-instructions.json" with { type: "json" };
import { control } from "dom-primitive-controller";
import { api } from "../js/shared/api.js";
import { state, syncIfOffline, applySnapshot } from "./state.js";
import { buildQueue, formatEta } from "../js/shared/queue.js";
import { showShare } from "./operations.js";
import { GENDERS, priorityReasons, priorityLevel } from "../js/shared/patient-priority.js";

const NAME_MIN = 2;
const MOBILE_PATTERN = /^[0-9]{10}$/;

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { toast.hidden = true; }, 4000);
}

/** Briefly shakes an invalid field and focuses it. */
function shake(input) {
    input.classList.remove("shake");
    void input.offsetWidth; // restart the animation
    input.classList.add("shake");
    input.addEventListener("animationend", () => input.classList.remove("shake"), { once: true });
    input.focus();
}

function setFormMessage(text, kind) {
    const el = document.getElementById("formMessage");
    el.textContent = text;
    el.className = `form-message ${kind ?? ""}`;
}

export function refreshPriorityPreview() {
    const form = document.getElementById("registerForm");
    const female = form.gender.value === "Female";
    document.getElementById("pregnancyField").hidden = !female;
    form.pregnant.disabled = !female;
    if (!female) form.pregnant.checked = false;
    const patient = { age: form.age.value === "" ? null : Number(form.age.value), gender: form.gender.value,
        emergency: form.emergency.checked, pregnant: form.pregnant.checked };
    const reasons = priorityReasons(patient);
    const hint = document.getElementById("priorityHint");
    hint.textContent = reasons.length ? `${reasons.join(" · ")} · ${patient.emergency ? "first in priority order" : "priority queue"}` : "Regular queue · arrival order";
    hint.dataset.level = String(priorityLevel(patient));
}

// Each click action receives the appointment id from the button's data-id.
const clickHandlers = {
    ticket: async id => {
        const item = state.appointments.find(a => String(a.id) === String(id));
        if (item?.ticketActive && !confirm("Replace this patient's ticket? The previous link will stop working.")) return;
        const ticket = await api.ticket(id);
        showShare(ticket, `Private ticket #${ticket.appointmentNo}`, "Scan to follow this appointment. Keep this link private. For phones, use the clinic's network address when opening the doctor console.");
    },
    undo: (id, button) => api.undo(id, button.dataset.event, Number(button.dataset.revision)),
    closeShare: () => document.getElementById("shareDialog").close(),
    copyShare: async () => {
        const field = document.getElementById("shareUrl");
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(field.value);
            showToast("Link copied");
        } else { field.select(); showToast("Press Ctrl+C to copy the selected link."); }
    },
    printTicket: () => window.print(),
    call: id => api.setStatus(id, "Called"),
    recall: id => api.setStatus(id, "Called"),       // refreshes calledAt -> display re-announces
    complete: id => api.setStatus(id, "Completed"),
    skip: id => api.skip(id),                         // no-show: back of the queue
    delete: id => {
        const item = state.appointments.find(a => String(a.id) === String(id));
        const label = item ? `#${item.appointmentNo} (${item.patientName})` : "this appointment";
        if (!confirm(`Remove appointment ${label}? It can be restored from Action history for 30 seconds.`)) return null;
        return api.remove(id);
    },
    // The queue (shared/queue.js) puts priority patients first and skipped ones last.
    callNext: () => {
        const next = state.queue[0];
        return next ? api.setStatus(next.id, "Called") : null;
    }
};

export const actions = {
    // Register form
    onSubmit: async (event) => {
        if (event.target.id !== "registerForm") return;
        event.preventDefault();

        const form = event.target;
        const patientName = form.patientName.value.trim();
        const mobileNumber = form.mobileNumber.value.trim();
        const age = form.age.value === "" ? null : Number(form.age.value);
        const gender = form.gender.value;

        if (patientName.length < NAME_MIN) {
            shake(form.patientName);
            return setFormMessage("Please enter the patient's name.", "error");
        }
        if (!MOBILE_PATTERN.test(mobileNumber)) {
            shake(form.mobileNumber);
            return setFormMessage("Mobile number must be 10 digits.", "error");
        }
        if (!Number.isInteger(age) || age < 0 || age > 120) {
            shake(form.age);
            return setFormMessage("Enter an age from 0 to 120 years.", "error");
        }
        if (!GENDERS.includes(gender)) {
            form.gender.focus();
            return setFormMessage("Please select a gender.", "error");
        }

        const submit = form.querySelector("button[type=submit]");
        submit.disabled = true;
        try {
            const created = await api.register({ patientName, mobileNumber, age, gender,
                emergency: form.emergency.checked, pregnant: gender === "Female" && form.pregnant.checked });
            await syncIfOffline();
            // The live update may arrive just before or after this response, so place the
            // new patient in the queue from what we know now.
            const others = state.appointments.filter(a => a.id !== created.id);
            const place = buildQueue([...others, created], state.current, Date.now(), state.consultMinutes ?? undefined)
                .find(q => q.id === created.id);
            const wait = place ? ` · queue position ${place.position}, wait ${formatEta(place.etaMinutes)}` : "";
            setFormMessage(`Registered ${created.patientName} — appointment #${created.appointmentNo}${wait}`, "success");
            form.reset();
            refreshPriorityPreview();
            form.patientName.focus();
        } catch (error) {
            setFormMessage(error.message, "error");
        } finally {
            submit.disabled = false;
        }
    },

    // Every button: dom-primitive-controller finds the .ks-control that was clicked.
    onClick: async (event) => {
        const button = control(event, controlInstructions);
        if (!button) return;

        const { action, id } = button.dataset;
        const handler = clickHandlers[action];
        if (!handler) return;

        button.disabled = true;
        try {
            const pending = handler(id, button);
            if (pending) {
                await pending;
                await syncIfOffline();
            }
        } catch (error) {
            showToast(error.message);
        } finally {
            button.disabled = false;
        }
    },

    // Status filter above the table
    onChange: (event) => {
        if (["gender", "emergency", "pregnant", "age"].includes(event.target.id)) { refreshPriorityPreview(); return; }
        if (event.target.id !== "statusFilter") return;
        state.filter = event.target.value;
        applySnapshot(state);
    },

    // Keep the mobile field digits-only while typing
    onInput: (event) => {
        const input = event.target;
        if (input.name === "age") { refreshPriorityPreview(); return; }
        if (input.name !== "mobileNumber") return;
        const digits = input.value.replace(/\D/g, "").slice(0, 10);
        if (digits !== input.value) input.value = digits;
    }
};

export default actions;
