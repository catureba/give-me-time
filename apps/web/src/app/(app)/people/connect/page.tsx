import { redirect } from "next/navigation";
import { Connect } from "@/components/Connect";
import { isSignedIn } from "@/server/guard";

export default async function ConnectPage() {
  if (!(await isSignedIn())) redirect("/login");
  return <Connect />;
}
