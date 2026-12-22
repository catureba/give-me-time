import { z } from "zod";

/** A calendar day as YYYY-MM-DD. Rejects dates that do not exist, such as 2026-02-30. */
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, "Data inexistente");
