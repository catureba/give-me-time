import { api } from "@/server/guard";
import { getStats } from "@/server/tasks";

export const GET = api(() => getStats());
