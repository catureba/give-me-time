import { deleteWeight, getWeights, setWeight } from "@/server/diet";
import { api } from "@/server/guard";

const query = (request: Request) => new URL(request.url).searchParams;

export const GET = api((request) => getWeights(query(request).get("from") ?? "", query(request).get("to") ?? ""));
export const PUT = api(async (request) => setWeight(await request.json()));
export const DELETE = api((request) => deleteWeight(query(request).get("date") ?? ""));
