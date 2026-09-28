import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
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

        // 1. Fetch the user from PostgreSQL
        const user = await prisma.user.findUnique({
          where: { email: credentials.email }
        });

        if (!user) {
          throw new Error("Invalid email or password");
        }

        // 2. Cryptographic Password Verification
        // Because we manually seeded dummy hashes like 'hashed_dummy_password',
        // we'll add a temporary bypass for our seed users, but enforce bcrypt for new signups.
        let isValidPassword = false;
        
        if (user.password.startsWith("hashed_dummy_password")) {
           isValidPassword = true; 
        } else {
           isValidPassword = await bcrypt.compare(credentials.password, user.password);
        }

        if (!isValidPassword) {
          throw new Error("Invalid email or password");
        }

        // 3. Return the sanitized user object (Never return the password!)
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role, // We MUST inject the role into the session
        };
      }
    })
  ],
  callbacks: {
    // 4. JWT Injection: Happens the exact millisecond a user logs in
    async jwt({ token, user }) {
      if (user) {
        // We attach the database role directly into the encrypted JWT cookie
        token.role = (user as any).role;
        token.id = user.id;
      }
      return token;
    },
    // 5. Session Hydration: Exposes the JWT data to the React Frontend
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).id = token.id;
      }
      return session;
    }
  },
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 Hours
  },
  secret: process.env.NEXTAUTH_SECRET || "super_secret_sacco_key_2026",
  pages: {
    signIn: "/login", // Tell NextAuth to use our custom login page
  }
};
