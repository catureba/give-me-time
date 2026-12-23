import { deleteFood, updateFood } from "@/server/diet";
import { api } from "@/server/guard";

type Context = RouteContext<"/api/diet/foods/[id]">;

export const PATCH = api(async (request, { params }: Context) =>
  updateFood((await params).id, await request.json(), {
    recalculate: new URL(request.url).searchParams.has("recalculate"),
  }),
);
export const DELETE = api(async (_request, { params }: Context) => deleteFood((await params).id));
