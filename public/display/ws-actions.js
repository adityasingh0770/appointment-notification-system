// Live updates for the display (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { render, flashNowCalling } from "./render.js";
import { announce } from "./notify.js";

// A "call" is identified by appointment id + calledAt, so a recall (new calledAt)
// counts as a new call and is announced again.
const callKey = (current) => (current ? `${current.id}|${current.calledAt}` : null);

let lastCallKey = null;
let firstSnapshot = true;

export const actions = {
    onOpen: () => setConnectionStatus(true),

    onState: (payload) => {
        render(payload);

        const key = callKey(payload.current);
        // The first snapshot after loading (or refreshing) the page only restores the
        // screen; it must not replay the sound for a call that happened earlier.
        if (!firstSnapshot && key && key !== lastCallKey) {
            flashNowCalling();
            announce(payload.current);
        }
        firstSnapshot = false;
        lastCallKey = key;
    },

    onClose: () => setConnectionStatus(false),
    onError: () => setConnectionStatus(false)
};

export default actions;
