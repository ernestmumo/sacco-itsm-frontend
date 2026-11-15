import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

// Helper function to create role-specific NextAuth instances
const createAuthOptions = (targetRole: string, cookieName: string): NextAuthOptions => ({
  providers: [
    CredentialsProvider({
      name: "SACCO Secure Login",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "name@email.com" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email }
        });

        if (!user) {
          throw new Error("Invalid email or password");
        }

        const isValidPassword = await bcrypt.compare(credentials.password, user.password);

        if (!isValidPassword) {
          throw new Error("Invalid email or password");
        }

        // Enforce role separation!
        if (user.role !== targetRole) {
          throw new Error(`Unauthorized: You do not have ${targetRole} privileges.`);
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phoneNumber: user.phoneNumber,
        };
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.id = user.id;
        token.phoneNumber = (user as any).phoneNumber;
        token.name = user.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).id = token.id;
        (session.user as any).phoneNumber = token.phoneNumber;
        session.user.name = token.name;
      }
      return session;
    }
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026",
  pages: {
    signIn: "/login",
  },
  cookies: {
    sessionToken: {
      name: cookieName,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      }
    }
  }
});

const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";

// Export the 3 distinct configs
export const adminAuthOptions = createAuthOptions("ADMIN", `${cookiePrefix}sacco-admin-token`);
export const devAuthOptions = createAuthOptions("DEVELOPER", `${cookiePrefix}sacco-dev-token`);
export const memberAuthOptions = createAuthOptions("MEMBER", `${cookiePrefix}sacco-member-token`);

// Export a generic authOptions that just defaults to ADMIN, for backwards compatibility
// during the transition, though we will update all routes.
export const authOptions = adminAuthOptions;
