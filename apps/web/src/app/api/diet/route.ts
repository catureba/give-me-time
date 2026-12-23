import { getDiary } from "@/server/diet";
import { api } from "@/server/guard";

export const GET = api((request) => getDiary(new URL(request.url).searchParams.get("date") ?? ""));
