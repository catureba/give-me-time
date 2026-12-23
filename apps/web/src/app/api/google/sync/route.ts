import { sync } from "@/server/google-sync";
import { api } from "@/server/guard";

export const POST = api(async () => sync());
