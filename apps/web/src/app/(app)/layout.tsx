import { Suspense, type ReactNode } from "react";
import { Shell } from "@/components/Shell";
import { signOut } from "@/server/auth";
import { authDisabled } from "@/server/config";
import { isSignedIn } from "@/server/guard";
import { redirect } from "next/navigation";

export default async function AppLayout({ children }: { children: ReactNode }) {
  if (!(await isSignedIn())) redirect("/login");
  async function leave() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <Suspense>
      <Shell signOut={authDisabled() ? undefined : leave}>{children}</Shell>
    </Suspense>
  );
}
