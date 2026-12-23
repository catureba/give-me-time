import { redirect } from "next/navigation";
import { People } from "@/components/People";
import { isSignedIn } from "@/server/guard";

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  if (!(await isSignedIn())) redirect("/login");
  const { id } = await searchParams;
  return (
    <People key={typeof id === "string" ? id : ""} initialId={typeof id === "string" ? id : undefined} />
  );
}
