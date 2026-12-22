import { api } from "@/server/guard";
import { readImage } from "@/server/uploads";

export const GET = api(async (_request, { params }: RouteContext<"/api/uploads/[name]">) =>
  readImage((await params).name),
);
