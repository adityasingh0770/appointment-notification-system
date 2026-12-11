// Generated CRUD wiring, extended with undo and private ticket operations.
import {Hono} from "hono";
import listHandler from "./handlers/list.js";
import createHandler from "./handlers/create.js";
import readHandler from "./handlers/read.js";
import updateHandler from "./handlers/update.js";
import deleteHandler from "./handlers/delete.js";
import undoHandler from "./handlers/undo.js";
import ticketHandler from "./handlers/ticket.js";
const routes = new Hono();
routes.get("/", listHandler);
routes.post("/", createHandler);
routes.get("/:id", readHandler);
routes.put("/:id", updateHandler);
routes.delete("/:id", deleteHandler);
routes.post("/:id/undo", undoHandler);
routes.post("/:id/ticket", ticketHandler);
export default routes;
