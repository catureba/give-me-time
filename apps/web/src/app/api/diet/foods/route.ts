import { createFood, listFoods } from "@/server/diet";
import { api } from "@/server/guard";

export const GET = api(() => listFoods());
export const POST = api(async (request) => createFood(await request.json()));
