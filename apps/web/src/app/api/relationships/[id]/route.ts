import { api } from "@/server/guard";
import { unrelate } from "@/server/people";

export const DELETE = api(async (_request, context: RouteContext<"/api/relationships/[id]">) =>
  unrelate((await context.params).id),
);
