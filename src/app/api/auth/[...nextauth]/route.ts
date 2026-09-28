import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

// NextAuth creates all the necessary endpoints under the hood:
// - POST /api/auth/signin
// - POST /api/auth/signout
// - GET /api/auth/session
// - GET /api/auth/providers

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
