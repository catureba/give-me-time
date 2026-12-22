import { api } from "@/server/guard";
import { createTask, listTasks } from "@/server/tasks";

export const GET = api(() => listTasks());
export const POST = api(async (request) => createTask(await request.json()));
