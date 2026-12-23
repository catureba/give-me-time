import { copyMeal } from "@/server/diet";
import { api } from "@/server/guard";

export const POST = api(async (request) => copyMeal(await request.json()));
