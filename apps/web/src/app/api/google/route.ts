import { disconnect, getStatus, updateSettings } from "@/server/google-sync";
import { api } from "@/server/guard";

export const GET = api(async () => getStatus());
export const PATCH = api(async (request) => updateSettings(await request.json()));
export const DELETE = api(async () => disconnect());
