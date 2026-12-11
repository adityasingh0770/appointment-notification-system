import { control } from "dom-primitive-controller";
import instructions from "../js/shared/control-instructions.json" with { type: "json" };
import { setConnectionStatus, formatTime } from "../js/shared/format.js";
import { formatEta } from "../js/shared/queue.js";
import { enableSound, disableSound, isSoundEnabled, announce, cancelAnnouncement } from "../display/notify.js";

export const state = { stopped: false, initialized: false, calledAt: null, live: null };
export const token = location.hash.slice(1);
const text = (id, value) => { document.getElementById(id).textContent = value; };

export function invalidTicket(message, recoverable = false) {
    state.stopped = !recoverable;
    cancelAnnouncement();
    document.getElementById("ticketHero").classList.remove("is-your-turn");
    document.getElementById("ticketDetails").hidden = true;
    text("ticketNumber", "—"); text("ticketStatus", recoverable ? "Appointment removed" : "Ticket unavailable"); text("ticketMessage", message);
    text("ticketUpdated", recoverable ? "Waiting for reception's update…" : "Ask reception for a new QR ticket.");
}

export default {
    onClick: event => {
        const button = control(event, instructions);
        if (button?.dataset.action !== "toggleSound") return;
        isSoundEnabled() ? disableSound() : enableSound();
        text("ticketSound", isSoundEnabled() ? "Sound on · tap to mute" : "Enable sound");
    },
    onOpen: (event, socket) => {
        setConnectionStatus(true);
        socket.send(JSON.stringify({ type: "subscribeTicket", token }));
    },
    onTicket: ticket => {
        if (!ticket.valid) { invalidTicket(ticket.error, ticket.recoverable); return; }
        state.stopped = false;
        document.getElementById("ticketDetails").hidden = false;
        document.getElementById("ticketHero").classList.toggle("is-your-turn", ticket.isCurrent);
        text("ticketNumber", `#${ticket.appointmentNo}`);
        text("ticketStatus", ticket.isCurrent ? "It's your turn" : ticket.status === "Completed" ? "Visit completed"
            : ticket.status === "Called" ? "Your number was called" : ticket.patientsAhead === 0 ? "You're next" : "You're in the queue");
        text("ticketMessage", ticket.isCurrent ? "Please proceed to the doctor." : ticket.status === "Completed"
            ? "Thank you. Your appointment is complete." : ticket.status === "Called" ? "Please check with reception."
            : `Queue position ${ticket.position}. We'll update this page when the queue changes.`);
        text("patientsAhead", ticket.status === "Waiting" ? ticket.patientsAhead : "—");
        text("ticketWait", ticket.etaMinutes === null ? "—" : formatEta(ticket.etaMinutes));
        text("ticketServing", ticket.nowServing === null ? "—" : `#${ticket.nowServing}`);
        text("ticketUpdated", `Updated ${formatTime(ticket.serverTime)}`);
        if (state.initialized && ticket.lastAction !== "undo" && ticket.isCurrent && ticket.calledAt !== state.calledAt) {
            announce({ appointmentNo: ticket.appointmentNo, patientName: "It is your turn" });
        } else if (!ticket.isCurrent || ticket.lastAction === "undo") cancelAnnouncement();
        state.calledAt = ticket.calledAt;
        state.initialized = true;
    },
    onClose: event => {
        cancelAnnouncement(); setConnectionStatus(false);
        if (event.code === 1008) invalidTicket("This ticket expired or was replaced or removed.");
    },
    onError: () => setConnectionStatus(false)
};
