// Behaviour for WebSocket events (routed by ws-primitive-bindings via ws-bindings.json).
import { setConnectionStatus } from "../js/shared/format.js";
import { applySnapshot } from "./state.js";

export const actions = {
    onOpen: () => setConnectionStatus(true),
    onState: (payload) => applySnapshot(payload),
    onClose: () => setConnectionStatus(false),
    onError: () => setConnectionStatus(false)
};

export default actions;
