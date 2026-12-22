import { signIn } from "@/server/auth";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error, next } = await searchParams;
  // Only ever return to the authorization page, never to an address taken from the URL.
  const redirectTo = typeof next === "string" && next.startsWith("/oauth/authorize?") ? next : "/";
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-semibold">Give Me Time</h1>
      <p className="text-sm text-zinc-500">Seu organizador pessoal de tarefas.</p>
      {error && <p className="text-sm text-red-600">Não foi possível entrar com essa conta.</p>}
      <form
        action={async () => {
          "use server";
          await signIn("google", { redirectTo });
        }}
      >
        <button className="btn-primary">Entrar com Google</button>
      </form>
    </main>
  );
}
