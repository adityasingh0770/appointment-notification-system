// Behaviour for the doctor console. bindings.json maps each DOM event to one of these.
import controlInstructions from "../js/shared/control-instructions.json" with { type: "json" };
import { control } from "dom-primitive-controller";
import { api } from "../js/shared/api.js";
import { state, syncIfOffline, applySnapshot } from "./state.js";
import { buildQueue } from "../js/shared/queue.js";
import { showShare } from "./operations.js";
import { GENDERS, priorityReasons, priorityLevel } from "../js/shared/patient-priority.js";
import { confirmAction, showNotice, showFormFeedback } from "../js/shared/feedback.js";

const NAME_MIN = 2;
const MOBILE_PATTERN = /^[0-9]{10}$/;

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
    hint.hidden = !reasons.length;
    hint.textContent = reasons.length ? `${reasons.join(" · ")} · Priority` : "";
    hint.dataset.level = String(priorityLevel(patient));
}

// Each click action receives the appointment id from the button's data-id.
const clickHandlers = {
    ticket: async (id, button) => {
        const item = state.appointments.find(a => String(a.id) === String(id));
        if (item?.ticketActive && !await confirmAction({ title: "Replace this ticket?", message: "The previous QR link will stop working.",
            confirmLabel: "Replace ticket", cancelLabel: "Keep ticket", returnFocus: button })) return null;
        const ticket = await api.ticket(id);
        showShare(ticket, `Ticket #${ticket.appointmentNo}`, "Scan to follow your place in the queue.");
    },
    undo: (id, button) => api.undo(id, button.dataset.event, Number(button.dataset.revision)),
    closeShare: () => document.getElementById("shareDialog").close(),
    copyShare: async () => {
        const field = document.getElementById("shareUrl");
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(field.value);
            showNotice("Ticket link copied.");
        } else { field.select(); showNotice("Press Ctrl+C to copy the link.", "info"); }
    },
    printTicket: () => window.print(),
    call: id => api.setStatus(id, "Called"),
    recall: id => api.setStatus(id, "Called"),       // refreshes calledAt -> display re-announces
    complete: id => api.setStatus(id, "Completed"),
    skip: id => api.skip(id),                         // no-show: back of the queue
    delete: async (id, button) => {
        const item = state.appointments.find(a => String(a.id) === String(id));
        const label = item ? `appointment #${item.appointmentNo}` : "this appointment";
        if (!await confirmAction({ title: `Remove ${label}?`, message: `${item?.patientName || "This patient"} will leave the queue. You can undo this for 30 seconds.`,
            confirmLabel: "Remove appointment", cancelLabel: "Keep appointment", danger: true, returnFocus: button })) return null;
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
        showFormFeedback();

        if (patientName.length < NAME_MIN) {
            return showFormFeedback("Enter the patient's name.", "error", form.patientName);
        }
        if (!MOBILE_PATTERN.test(mobileNumber)) {
            return showFormFeedback("Enter a 10-digit mobile number.", "error", form.mobileNumber);
        }
        if (!Number.isInteger(age) || age < 0 || age > 120) {
            return showFormFeedback("Enter an age from 0 to 120 years.", "error", form.age);
        }
        if (!GENDERS.includes(gender)) {
            return showFormFeedback("Select a gender.", "error", form.gender);
        }

        const submit = form.querySelector("button[type=submit]");
        submit.disabled = true;
        submit.textContent = "Registering…";
        try {
            const created = await api.register({ patientName, mobileNumber, age, gender,
                emergency: form.emergency.checked, pregnant: gender === "Female" && form.pregnant.checked });
            await syncIfOffline();
            // The live update may arrive just before or after this response, so place the
            // new patient in the queue from what we know now.
            const others = state.appointments.filter(a => a.id !== created.id);
            const place = buildQueue([...others, created], state.current, Date.now(), state.consultMinutes ?? undefined)
                .find(q => q.id === created.id);
            const position = place ? place.position === 1 ? " Next in line." : ` Position ${place.position} in the queue.` : "";
            showFormFeedback(`Appointment #${created.appointmentNo} registered.${position}`, "success");
            form.reset();
            refreshPriorityPreview();
            form.patientName.focus();
        } catch (error) {
            showFormFeedback(error.message, "error");
        } finally {
            submit.disabled = false;
            submit.textContent = "Register patient";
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
            const item = state.appointments.find(a => String(a.id) === String(id));
            const result = await handler(id, button);
            if (result != null) {
                await syncIfOffline();
                const number = result.appointmentNo ?? item?.appointmentNo;
                const messages = {
                    call: `Calling appointment #${number}.`, recall: `Calling appointment #${number} again.`,
                    callNext: `Calling appointment #${number}.`, complete: `Appointment #${number} completed.`,
                    skip: `Appointment #${number} moved to the back of its queue.`,
                    delete: `Appointment #${number} removed.`, undo: "Change undone."
                };
                if (messages[action]) showNotice(messages[action]);
            }
        } catch (error) {
            showNotice(error.message, "error");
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
        if (input.getAttribute("aria-invalid") === "true" || document.getElementById("formStatus").childElementCount) showFormFeedback();
        if (input.name === "age") { refreshPriorityPreview(); return; }
        if (input.name !== "mobileNumber") return;
        const digits = input.value.replace(/\D/g, "").slice(0, 10);
        if (digits !== input.value) input.value = digits;
    }
};

export default actions;
