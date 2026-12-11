# A short interview demonstration

Run `npm install`, then `npm start`. Open `/doctor/` directly. Use fictional patient details for the demonstration.

## Demonstrate the three additions

1. Open `/display/?screen=Lobby` and `/display/?screen=Hall%20B` on any browsers or TVs. The display opens without a sound popup; tap **Sound** once if you want announcements. No pairing is required.
2. Register fictional patients with age and gender. Show that age 60+ and a checked pregnancy input (shown for Female) receive priority, and an emergency moves ahead of both. Patients within the same group follow arrival order. Open **More → QR ticket** for a patient and scan it from a phone. Use the computer's LAN URL or `PUBLIC_BASE_URL` when creating phone links.
3. Call that patient. Show the waiting-room displays, the personal ticket changing to **It's your turn**, and **2/2 displays confirmed** in the doctor console. Explain that a browser receipt confirms rendering, not the physical screen or speaker.
4. Close one display and point out its Offline status. Recall the patient to request a fresh announcement and fresh receipts from the remaining display. Reopen the display to show snapshot recovery.
5. Click **Complete**, then expand **Activity & undo** and select **Undo** within 30 seconds. The patient returns to the previous state and both events remain recorded. Undo restores the state silently; it does not replay an old call.
6. Open a second doctor tab. Change the same appointment and explain why an older undo receives a conflict instead of overwriting the later change. Run `npm test` to show the automated conflict and expiry checks.

## Explain the implementation

- **Delivery:** each new call gets a unique ID. A display acknowledges that ID after a rendering opportunity. The server accepts receipts only from display connections for the current ID; duplicate and stale receipts cannot inflate the count. Latency is measured on the server clock.
- **Ticket projection:** the patient link contains 32 random bytes, and the server stores only its SHA-256 hash. A ticket subscription receives an explicit, limited projection of that patient's queue state. Displays receive names for the required waiting-room view, but no phone numbers or action history. The doctor console and APIs are public, so these screen projections are not a clinic-wide access-control boundary.
- **Undo:** a mutation saves the previous operational fields and increments the appointment revision. The server validates the exact event ID, revision and 30-second deadline before restoring anything. Undo appends a reversal; it never erases the original event.
- **Storage:** the appointment and its history share one JSON record and one atomic file replacement. A write lock serializes mutations. Existing JSON rows work without migration. Removed records remain archived, so their numbers are not reused.
- **Reuse:** KeshavSoft packages still generate the CRUD foundation and handle DOM/WebSocket bindings. `qrcode` is the only added direct dependency, used for local image generation. No QR service receives the private URLs.

## Be precise about the limits

This remains a small, single-process interview demo with open doctor and display access. Anyone with the URL can view and change appointments. The action feed records Staff, not named individual accounts. Display receipts are live process state, and a receipt cannot prove that a physical speaker was audible. Patient sounds require a click and an open browser page; they are not background push or SMS notifications. Use HTTPS and fictional patient records for the hosted demo.
