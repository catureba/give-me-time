const EVERY = 5 * 60_000;

/** Keeps the Google calendar in step while the server is up. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sync } = await import("./server/google-sync");
    setInterval(() => sync().catch((e: Error) => console.error("Sincronização com o Google:", e.message)), EVERY).unref();
  }
}
