import { api } from "@/server/guard";
import { listGrants } from "@/server/oauth";

export const GET = api(() => listGrants());
