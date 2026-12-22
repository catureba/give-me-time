import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TokenManager } from "@/components/TokenManager";
import { isSignedIn } from "@/server/guard";

export default async function Settings() {
  if (!(await isSignedIn())) redirect("/login");
  const list = await headers();
  const protocol = list.get("x-forwarded-proto") ?? "http";
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <Link href="/" className="btn">‹ Voltar</Link>
      <h1 className="text-xl font-semibold">Conectar uma IA (MCP)</h1>
      <TokenManager url={`${protocol}://${list.get("host")}/api/mcp`} />
    </main>
  );
}
