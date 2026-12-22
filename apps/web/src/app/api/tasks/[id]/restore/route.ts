import { api } from "@/server/guard";
import { restoreTask } from "@/server/tasks";

export const POST = api(async (_request, { params }: RouteContext<"/api/tasks/[id]/restore">) =>
  restoreTask((await params).id),
);
