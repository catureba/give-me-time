import { api } from "@/server/guard";
import { revokeGrant, setGrantPeople } from "@/server/oauth";

export const DELETE = api(async (_request, { params }: RouteContext<"/api/connections/[id]">) =>
  revokeGrant((await params).id),
);

export const PATCH = api(async (request, { params }: RouteContext<"/api/connections/[id]">) =>
  setGrantPeople((await params).id, (await request.json()).people === true),
);
