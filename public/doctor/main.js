// Doctor console wiring (KeshavSoft "3-file standard": bindings.json + actions.js + one bind call).
import bindings from "./bindings.json" with { type: "json" };
import actions from "./actions.js";
import wsBindings from "./ws-bindings.json" with { type: "json" };
import wsActions from "./ws-actions.js";

import { bindEvents } from "dom-primitive-bindings";
import { connectLive } from "../js/shared/live-connection.js";
import { state, refreshQueue } from "./state.js";
import { render } from "./render.js";
import { requireStaff } from "../js/shared/staff-login.js";
import { refreshUndoButtons } from "./operations.js";

// One delegated listener per event type on #doctorApp handles every form, button and select.
if (await requireStaff()) {
    bindEvents("doctorApp", bindings, actions);

    // Live state from the server; it arrives as { type: "state", ... } messages.
    state.live = connectLive(wsBindings, wsActions, { shouldReconnect: () => !state.sessionExpired });

    // Wait estimates count down as time passes, even when nothing changes.
    setInterval(() => { refreshQueue(); render(state); }, 30000);
    setInterval(refreshUndoButtons, 1000);
}
