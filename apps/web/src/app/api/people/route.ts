import { api } from "@/server/guard";
import { createPerson, getDirectory } from "@/server/people";

export const GET = api(async () => getDirectory());
export const POST = api(async (request) => createPerson(await request.json()));
