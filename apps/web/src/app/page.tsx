import { redirect } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";
import { signOut } from "@/server/auth";
import { authDisabled } from "@/server/config";
import { isSignedIn } from "@/server/guard";

export default async function Home() {
  if (!(await isSignedIn())) redirect("/login");
  async function leave() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return <Dashboard signOut={authDisabled() ? undefined : leave} />;
}
