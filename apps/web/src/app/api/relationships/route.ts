import { api } from "@/server/guard";
import { relate } from "@/server/people";

export const POST = api(async (request) => relate(await request.json()));
