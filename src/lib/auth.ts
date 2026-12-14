import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import type { AppRole } from "@/types/next-auth";

// Helper function to create role-specific NextAuth instances with multi-SACCO claims
const createAuthOptions = (
  targetRole: AppRole,
  cookieName: string
): NextAuthOptions => ({
  providers: [
    CredentialsProvider({
      name: "SACCO Secure Login",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "name@email.com" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        const email = credentials.email.trim().toLowerCase();

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            sacco: {
              select: {
                id: true,
                name: true,
                slug: true,
                isActive: true,
              },
            },
          },
        });

        if (!user) {
          throw new Error("Invalid email or password");
        }

        const isValidPassword = await bcrypt.compare(
          credentials.password,
          user.password
        );

        if (!isValidPassword) {
          throw new Error("Invalid email or password");
        }

        // Enforce strict role separation
        if (user.role !== targetRole) {
          throw new Error(
            `Unauthorized: You do not have ${targetRole} privileges.`
          );
        }

        // Enforce active SACCO tenant workspace
        if (!user.sacco || !user.sacco.isActive) {
          throw new Error(
            "Your SACCO workspace is inactive. Contact platform support."
          );
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role as AppRole,
          phoneNumber: user.phoneNumber,
          saccoId: user.saccoId,
          saccoSlug: user.sacco.slug,
          saccoName: user.sacco.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.role = user.role;
        token.phoneNumber = user.phoneNumber ?? null;
        token.name = user.name;
        token.saccoId = user.saccoId;
        token.saccoSlug = user.saccoSlug;
        token.saccoName = user.saccoName;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.email = token.email;
        session.user.role = token.role;
        session.user.phoneNumber = token.phoneNumber ?? null;
        session.user.name = token.name;
        session.user.saccoId = token.saccoId;
        session.user.saccoSlug = token.saccoSlug;
        session.user.saccoName = token.saccoName;
      }
      return session;
    },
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
      },
    },
  },
});

const cookiePrefix = process.env.NODE_ENV === "production" ? "__Secure-" : "";

// Export the 3 distinct role-isolated configs
export const adminAuthOptions = createAuthOptions(
  "ADMIN",
  `${cookiePrefix}sacco-admin-token`
);
export const devAuthOptions = createAuthOptions(
  "DEVELOPER",
  `${cookiePrefix}sacco-dev-token`
);
export const memberAuthOptions = createAuthOptions(
  "MEMBER",
  `${cookiePrefix}sacco-member-token`
);

// Generic alias kept for backwards compatibility during transition
export const authOptions = adminAuthOptions;
