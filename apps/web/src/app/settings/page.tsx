import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConnectGuide } from "@/components/ConnectGuide";
import { AccessList, TokenManager } from "@/components/TokenManager";
import { isSignedIn } from "@/server/guard";
import { mcpUrl, publicUrl } from "@/server/url";

export default async function Settings() {
  if (!(await isSignedIn())) redirect("/login");
  const url = mcpUrl(publicUrl(await headers()));
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4">
      <Link href="/" className="btn">‹ Voltar</Link>
      <h1 className="text-xl font-semibold">Conectar uma IA</h1>
      <ConnectGuide url={url} />
      <section className="space-y-2">
        <h2 className="font-semibold">Conexões autorizadas</h2>
        <p className="text-sm text-zinc-500">Cada conexão começa vendo só as tarefas. Marque “Acessar pessoas e círculos” para liberar.</p>
        <AccessList endpoint="/api/connections" empty="Nenhuma IA conectada ainda." />
      </section>
      <details>
        <summary className="cursor-pointer text-sm font-medium">Avançado: token manual</summary>
        <div className="mt-3">
          <TokenManager url={url} />
        </div>
      </details>
    </main>
  );
}
