import { addEntries } from "@/server/diet";
import { api } from "@/server/guard";

export const POST = api(async (request) => addEntries(await request.json()));
