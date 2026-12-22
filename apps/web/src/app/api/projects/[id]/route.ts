import { api } from "@/server/guard";
import { deleteProject, updateProject } from "@/server/projects";

type Context = RouteContext<"/api/projects/[id]">;

export const PATCH = api(async (request, { params }: Context) =>
  updateProject((await params).id, await request.json()),
);
export const DELETE = api(async (_request, { params }: Context) => deleteProject((await params).id));
