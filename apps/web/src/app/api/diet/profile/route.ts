import { saveProfile } from "@/server/diet";
import { api } from "@/server/guard";

export const PUT = api(async (request) => saveProfile(await request.json()));
