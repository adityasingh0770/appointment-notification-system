// Behaviour for WebSocket events (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { applySnapshot, state } from "./state.js";
import { renderDelivery } from "./operations.js";
import { showStaffLogin } from "../js/shared/staff-login.js";

export const actions = {
    onOpen: () => setConnectionStatus(true),
    onState: (payload) => applySnapshot(payload),
    onDelivery: payload => { state.delivery = payload; renderDelivery(payload); },
    onClose: event => {
        setConnectionStatus(false);
        if (event.code === 1008) { state.sessionExpired = true; showStaffLogin("Your session expired. Sign in again."); }
    },
    onError: () => setConnectionStatus(false)
};

export default actions;
