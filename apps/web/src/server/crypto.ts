import { createHash, randomBytes } from "node:crypto";

export const secret = (prefix: string) => `${prefix}_${randomBytes(32).toString("base64url")}`;
export const sha256 = (value: string, encoding: "hex" | "base64url" = "hex") =>
  createHash("sha256").update(value).digest(encoding);
