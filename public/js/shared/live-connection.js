// Opens the /ws WebSocket and routes its messages with ws-primitive-bindings.
// If the connection drops, it reconnects (1s, 2s, 4s ... up to 10s) and binds
// the same bindings/actions to the new socket. The server sends the full state
// on every connect, so screens recover by themselves after a refresh or outage.
import { bindWs } from "ws-primitive-bindings";

export function connectLive(bindings, actions, { role = "staff", params = () => ({}), shouldReconnect = () => true } = {}) {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    let socket = null;
    let attempt = 0;

    const open = () => {
        const query = new URLSearchParams({ role, ...params() });
        socket = new WebSocket(`${protocol}//${location.host}/ws?${query}`);
        bindWs(socket, bindings, actions);

        socket.addEventListener("open", () => { attempt = 0; });
        socket.addEventListener("close", () => {
            if (!shouldReconnect()) return;
            const delay = Math.min(1000 * 2 ** attempt, 10000);
            attempt += 1;
            setTimeout(open, delay);
        });
    };

    open();

    return {
        isOpen: () => socket?.readyState === WebSocket.OPEN,
        send: payload => {
            if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
        }
    };
}

export default connectLive;
