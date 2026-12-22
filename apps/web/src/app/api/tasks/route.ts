import { api } from "@/server/guard";
import { createTask, listTasks, listTrash } from "@/server/tasks";

export const GET = api(async (request) =>
  new URL(request.url).searchParams.has("trash") ? listTrash() : listTasks(),
);
export const POST = api(async (request) => createTask(await request.json()));
