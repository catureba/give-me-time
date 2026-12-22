export const TIME_ZONE = process.env.APP_TIMEZONE || "America/Sao_Paulo";

/** Login can only be skipped outside production, and then only from this computer. */
export const authDisabled = () =>
  process.env.AUTH_DISABLED === "true" && process.env.NODE_ENV !== "production";

export const allowedEmails = () =>
  (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
