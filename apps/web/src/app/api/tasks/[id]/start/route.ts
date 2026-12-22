import { api } from "@/server/guard";
import { startTask } from "@/server/tasks";

export const POST = api(async (_request, { params }: RouteContext<"/api/tasks/[id]/start">) =>
  startTask((await params).id),
);
