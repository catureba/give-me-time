import { api } from "@/server/guard";
import { startTask, stopTask } from "@/server/tasks";

export const POST = api(async (_request, { params }: RouteContext<"/api/tasks/[id]/start">) =>
  startTask(decodeURIComponent((await params).id)),
);

export const DELETE = api(async (_request, { params }: RouteContext<"/api/tasks/[id]/start">) =>
  stopTask((await params).id),
);
