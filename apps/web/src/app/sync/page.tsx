import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GoogleSync } from "@/components/GoogleSync";
import { isSignedIn } from "@/server/guard";
import { publicUrl } from "@/server/url";

const MESSAGES: Record<string, string> = {
  config: "O servidor não tem as credenciais do Google.",
  permissao: "Marque todas as permissões na tela do Google.",
  acesso: "Não foi possível conectar. Tente de novo.",
};

export default async function SyncPage({ searchParams }: PageProps<"/sync">) {
  if (!(await isSignedIn())) redirect("/login");
  const { erro, conectado } = await searchParams;
  const callback = `${publicUrl(await headers())}/api/google/callback`;
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <Link href="/" className="btn">‹ Voltar</Link>
      <h1 className="text-xl font-semibold">Google Agenda</h1>
      {typeof erro === "string" && <p role="alert" className="text-sm text-red-600">{MESSAGES[erro] ?? MESSAGES.acesso}</p>}
      {conectado && <p className="text-sm text-emerald-600">Conectado. Escolha a agenda e o sentido abaixo.</p>}
      <GoogleSync callbackUrl={callback} />
    </main>
  );
}
