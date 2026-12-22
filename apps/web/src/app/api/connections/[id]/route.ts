import { api } from "@/server/guard";
import { revokeGrant } from "@/server/oauth";

export const DELETE = api(async (_request, { params }: RouteContext<"/api/connections/[id]">) =>
  revokeGrant((await params).id),
);
