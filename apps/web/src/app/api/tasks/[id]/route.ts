import { api } from "@/server/guard";
import { deleteTask, getTask, getTaskHistory, updateTask, type Scope } from "@/server/tasks";

type Context = RouteContext<"/api/tasks/[id]">;

const idOf = async ({ params }: Context) => decodeURIComponent((await params).id);
const scopeOf = (request: Request): Scope => {
  const value = new URL(request.url).searchParams.get("scope");
  return value === "following" || value === "all" ? value : "one";
};

export const GET = api(async (_request, context: Context) => {
  const id = await idOf(context);
  return { task: await getTask(id), history: await getTaskHistory(id) };
});

export const PATCH = api(async (request, context: Context) =>
  updateTask(await idOf(context), await request.json(), scopeOf(request)),
);

export const DELETE = api(async (request, context: Context) =>
  deleteTask(await idOf(context), {
    scope: scopeOf(request),
    permanent: new URL(request.url).searchParams.has("permanent"),
  }),
);
