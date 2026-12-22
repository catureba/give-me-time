import "server-only";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { allowedEmails } from "./config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // This is a personal app: only the listed Google accounts get in.
    signIn: ({ profile }) =>
      profile?.email_verified === true && allowedEmails().includes(profile.email!.toLowerCase()),
  },
});
