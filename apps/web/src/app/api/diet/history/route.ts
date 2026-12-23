import { getHistory } from "@/server/diet";
import { api } from "@/server/guard";

export const GET = api((request) => {
  const query = new URL(request.url).searchParams;
  return getHistory(query.get("from") ?? "", query.get("to") ?? "");
});
