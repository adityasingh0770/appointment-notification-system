// Live updates for the display (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { render, flashNowCalling } from "./render.js";
import { announce, cancelAnnouncement } from "./notify.js";
import { createCallTracker } from "./call-tracker.js";

const trackCall = createCallTracker();

export const actions = {
    onOpen: () => setConnectionStatus(true),

    onState: (payload) => {
        render(payload);

        const call = trackCall(payload);
        if (call.announce) {
            flashNowCalling();
            announce(payload.current);
        } else if (call.changed) {
            cancelAnnouncement();
        }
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
