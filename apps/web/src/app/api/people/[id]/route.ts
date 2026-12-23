import { api } from "@/server/guard";
import { deletePerson, updatePerson } from "@/server/people";

type Context = RouteContext<"/api/people/[id]">;

export const PATCH = api(async (request, context: Context) =>
  updatePerson((await context.params).id, await request.json()),
);
export const DELETE = api(async (_request, context: Context) => deletePerson((await context.params).id));
