import Link from "next/link";
import { redirect } from "next/navigation";
import { People } from "@/components/People";
import { isSignedIn } from "@/server/guard";

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  if (!(await isSignedIn())) redirect("/login");
  const { id } = await searchParams;
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <Link href="/" className="btn">‹ Voltar</Link>
      <h1 className="text-xl font-semibold">Pessoas</h1>
      <People initialId={typeof id === "string" ? id : undefined} />
    </main>
  );
}
