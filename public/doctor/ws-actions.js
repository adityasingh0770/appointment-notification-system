// Behaviour for WebSocket events (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { applySnapshot, state } from "./state.js";
import { renderDelivery } from "./operations.js";

export const actions = {
    onOpen: () => setConnectionStatus(true),
    onState: (payload) => applySnapshot(payload),
    onDelivery: payload => { state.delivery = payload; renderDelivery(payload); },
    onClose: () => setConnectionStatus(false),
    onError: () => setConnectionStatus(false)
};

export default actions;
