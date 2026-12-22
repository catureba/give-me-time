import { api } from "@/server/guard";
import { createProject, listProjects } from "@/server/projects";

export const GET = api(() => listProjects());
export const POST = api(async (request) => createProject(await request.json()));
