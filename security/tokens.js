import { randomBytes, createHash } from "node:crypto";

export const hashToken = token => createHash("sha256").update(String(token)).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
