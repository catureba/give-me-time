import { setGoals } from "@/server/diet";
import { api } from "@/server/guard";

export const PUT = api(async (request) => setGoals(await request.json()));
