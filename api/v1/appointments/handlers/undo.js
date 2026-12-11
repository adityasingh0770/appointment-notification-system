import { withWriteLock } from "../rules.js";
import { readRows, writeRows, publicAppointment } from "../../../../storage/appointments.js";
import { undoAction } from "../history.js";

export default async function undo(c) {
    const body = await c.req.json().catch(() => null);
    if (!body || typeof body.eventId !== "string" || !Number.isInteger(body.expectedRevision)) {
        return c.json({ error: "Send eventId and expectedRevision for the action to undo." }, 400);
    }
    return withWriteLock(async () => {
        const rows = await readRows();
        const row = rows.find(a => String(a.id) === c.req.param("id"));
        if (!row) return c.json({ error: "Not found" }, 404);
        const result = undoAction(row, body.eventId, body.expectedRevision);
        if (result.error) return c.json({ error: result.error }, result.status);
        await writeRows(rows);
        return c.json(publicAppointment(row));
    });
}
