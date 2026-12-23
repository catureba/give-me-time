import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { GoogleSync } from "@/components/GoogleSync";
import { Alert, PageHeader } from "@/components/ui";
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
    <div className="max-w-2xl space-y-4">
      <PageHeader title="Google Agenda" subtitle="Sincronize tarefas e aniversários" />
      {typeof erro === "string" && <Alert tone="error">{MESSAGES[erro] ?? MESSAGES.acesso}</Alert>}
      {conectado && <Alert>Conectado. Escolha a agenda e o sentido abaixo.</Alert>}
      <GoogleSync callbackUrl={callback} />
    </div>
  );
}
