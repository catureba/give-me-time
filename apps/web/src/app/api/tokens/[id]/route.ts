import { api } from "@/server/guard";
import { revokeToken, setTokenPeople } from "@/server/tokens";

export const DELETE = api(async (_request, { params }: RouteContext<"/api/tokens/[id]">) =>
  revokeToken((await params).id),
);

export const PATCH = api(async (request, { params }: RouteContext<"/api/tokens/[id]">) =>
  setTokenPeople((await params).id, (await request.json()).people === true),
);
