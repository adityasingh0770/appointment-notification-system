import { withWriteLock } from "../rules.js";
import { readRows, writeRows } from "../../../../storage/appointments.js";
import { issueTicket, shareUrl, qrShare } from "../../../../tickets/service.js";

export default async function ticket(c) {
    return withWriteLock(async () => {
        const rows = await readRows();
        const row = rows.find(a => !a.deletedAt && String(a.id) === c.req.param("id"));
        if (!row) return c.json({ error: "Not found" }, 404);
        const token = issueTicket(row);
        const share = await qrShare(shareUrl(c, "/ticket/", token));
        await writeRows(rows);
        return c.json({ ...share, appointmentNo: row.appointmentNo, expiresAt: row.ticket.expiresAt });
    });
}
