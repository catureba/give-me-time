import { deleteGoalChange, getGoalScreen, setGoals } from "@/server/diet";
import { api } from "@/server/guard";

export const GET = api(() => getGoalScreen());
export const PUT = api(async (request) => setGoals(await request.json()));
export const DELETE = api((request) => deleteGoalChange(new URL(request.url).searchParams.get("date") ?? ""));
