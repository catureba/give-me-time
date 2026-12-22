import { api } from "@/server/guard";
import { deleteTask, getTask, getTaskHistory, updateTask } from "@/server/tasks";

type Context = RouteContext<"/api/tasks/[id]">;

export const GET = api(async (_request, { params }: Context) => {
  const { id } = await params;
  return { task: await getTask(id), history: await getTaskHistory(id) };
});

export const PATCH = api(async (request, { params }: Context) =>
  updateTask((await params).id, await request.json()),
);

export const DELETE = api(async (_request, { params }: Context) => deleteTask((await params).id));
