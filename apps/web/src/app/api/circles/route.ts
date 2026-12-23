import { api } from "@/server/guard";
import { createCircle } from "@/server/people";

export const POST = api(async (request) => createCircle(await request.json()));
