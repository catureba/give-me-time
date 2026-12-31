import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/server/guard";
import { OAuthError, issueCode, readAuthorizeRequest, type AuthorizeParams } from "@/server/oauth";
import { publicUrl } from "@/server/url";

export default async function Authorize({ searchParams }: PageProps<"/oauth/authorize">) {
  const params: AuthorizeParams = await searchParams;
  const request = await readAuthorizeRequest(params).catch((error) => {
    if (error instanceof OAuthError) return error;
    throw error;
  });

  if (request instanceof OAuthError) {
    return (
      <main className="mx-auto max-w-sm p-6 text-center">
        <h1 className="mb-2 text-xl font-semibold">Não foi possível conectar</h1>
        <p className="text-sm text-zinc-500">{request.message}</p>
      </main>
    );
  }

  if (!(await isSignedIn())) {
    const query = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string"),
    );
    redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`);
  }

  async function decide(form: FormData) {
    "use server";
    // A server action is its own request: check the session and the parameters again.
    if (!(await isSignedIn())) redirect("/login");
    const checked = await readAuthorizeRequest(params);
    const back = new URL(checked.redirectUri);
    if (form.get("decision") === "allow") back.searchParams.set("code", await issueCode(checked));
    else back.searchParams.set("error", "access_denied");
    if (checked.state) back.searchParams.set("state", checked.state);
    back.searchParams.set("iss", publicUrl(await headers()));
    redirect(back.toString());
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">Conectar ao Give Me Time?</h1>
      <p className="text-sm">
        <strong>{request.clientName}</strong> quer ler, criar, alterar e excluir suas
        tarefas, dieta, pessoas e círculos, e controlar a sincronização com o Google Agenda.
      </p>
      <p className="text-xs text-zinc-500">
        Você voltará para <strong>{new URL(request.redirectUri).host}</strong>. Só permita se foi você que
        começou esta conexão agora.
      </p>
      <form action={decide} className="flex justify-center gap-2">
        <button className="btn" name="decision" value="deny">
          Recusar
        </button>
        <button className="btn-primary" name="decision" value="allow">
          Permitir
        </button>
      </form>
    </main>
  );
}
