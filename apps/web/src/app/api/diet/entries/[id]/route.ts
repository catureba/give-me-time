import { deleteEntry, updateEntry } from "@/server/diet";
import { api } from "@/server/guard";

type Context = RouteContext<"/api/diet/entries/[id]">;

export const PATCH = api(async (request, { params }: Context) => updateEntry((await params).id, await request.json()));
export const DELETE = api(async (_request, { params }: Context) => deleteEntry((await params).id));
