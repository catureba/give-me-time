import { api } from "@/server/guard";
import { revokeToken } from "@/server/tokens";

export const DELETE = api(async (_request, { params }: RouteContext<"/api/tokens/[id]">) =>
  revokeToken((await params).id),
);
