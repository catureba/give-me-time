import { saveRecipe } from "@/server/diet";
import { api } from "@/server/guard";

type Context = RouteContext<"/api/diet/recipes/[id]">;

export const PUT = api(async (request, { params }: Context) => saveRecipe(await request.json(), (await params).id));
