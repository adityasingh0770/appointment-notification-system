// Live updates for the display (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { render, flashNowCalling } from "./render.js";
import { announce, cancelAnnouncement, isSoundEnabled } from "./notify.js";
import { createCallTracker } from "./call-tracker.js";
import { callKey } from "../js/shared/call-key.js";

const trackCall = createCallTracker();
let currentSocket = null;
let latestKey = null;
export function reportScreenStatus() {
    if (currentSocket?.readyState === WebSocket.OPEN) {
        currentSocket.send(JSON.stringify({ type: "displayStatus", soundEnabled: isSoundEnabled() }));
    }
}

export const actions = {
    onOpen: (event, socket) => { currentSocket = socket; setConnectionStatus(true); reportScreenStatus(); },
    onWelcome: payload => sessionStorage.setItem("displayId", payload.screenId),

    onState: (payload, event, socket) => {
        render(payload);

        const call = trackCall(payload);
        if (call.announce) {
            flashNowCalling();
            announce(payload.current);
        } else if (call.changed) {
            cancelAnnouncement();
        }
        latestKey = callKey(payload.current);
        const key = latestKey;
        // Wait for a rendering opportunity. Never acknowledge a superseded call.
        if (key) requestAnimationFrame(() => requestAnimationFrame(() => {
            if (latestKey === key && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({ type: "displayAck", callId: key, soundEnabled: isSoundEnabled() }));
            }
        }));
    },

    onClose: () => {
        cancelAnnouncement();
        setConnectionStatus(false);
    },
    onError: () => {
        cancelAnnouncement();
        setConnectionStatus(false);
    }
};

export default actions;
