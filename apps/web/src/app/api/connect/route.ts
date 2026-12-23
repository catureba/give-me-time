import { api } from "@/server/guard";
import { answerConnections, getGame, undoAnswer } from "@/server/people";

export const GET = api(async (request) => getGame(new URL(request.url).searchParams.get("circle") ?? undefined));
export const POST = api(async (request) => ({ saved: await answerConnections([await request.json()]) }));
export const DELETE = api(async (request) => undoAnswer(await request.json()));
