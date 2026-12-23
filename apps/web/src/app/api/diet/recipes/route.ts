import { saveRecipe } from "@/server/diet";
import { api } from "@/server/guard";

export const POST = api(async (request) => saveRecipe(await request.json()));
