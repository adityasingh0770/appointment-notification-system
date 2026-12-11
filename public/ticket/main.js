import { bindEvents } from "dom-primitive-bindings";
import { connectLive } from "../js/shared/live-connection.js";
import bindings from "./bindings.json" with { type: "json" };
import wsBindings from "./ws-bindings.json" with { type: "json" };
import actions, { state, token, invalidTicket } from "./actions.js";

bindEvents("ticketApp", bindings, actions);
if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    invalidTicket("Open the complete private link from your QR ticket.");
} else {
    state.live = connectLive(wsBindings, actions, { role: "ticket", shouldReconnect: () => !state.stopped });
    setInterval(() => state.live.send({ type: "sync" }), 30000);
}
