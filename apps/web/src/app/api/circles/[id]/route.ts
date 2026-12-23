import { api } from "@/server/guard";
import { deleteCircle, updateCircle } from "@/server/people";

type Context = RouteContext<"/api/circles/[id]">;

export const PATCH = api(async (request, context: Context) =>
  updateCircle((await context.params).id, await request.json()),
);
export const DELETE = api(async (_request, context: Context) => deleteCircle((await context.params).id));
