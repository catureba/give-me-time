import { redirect } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";
import { isSignedIn } from "@/server/guard";

export default async function Home() {
  if (!(await isSignedIn())) redirect("/login");
  return <Dashboard />;
}
