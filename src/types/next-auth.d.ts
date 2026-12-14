import type { DefaultSession, DefaultUser } from "next-auth";
import "next-auth/jwt";

export type AppRole = "ADMIN" | "DEVELOPER" | "MEMBER";

declare module "next-auth" {
  /**
   * Returned by `useSession`, `getSession` and received as a prop on the `SessionProvider` React Context
   */
  interface Session {
    user: {
      id: string;
      role: AppRole;
      phoneNumber?: string | null;
      saccoId: string;
      saccoSlug: string;
      saccoName: string;
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    id: string;
    role: AppRole;
    phoneNumber?: string | null;
    saccoId: string;
    saccoSlug: string;
    saccoName: string;
  }
}

declare module "next-auth/jwt" {
  /** Returned by the `jwt` callback and `getToken`, when using JWT sessions */
  interface JWT {
    id: string;
    role: AppRole;
    phoneNumber?: string | null;
    saccoId: string;
    saccoSlug: string;
    saccoName: string;
  }
}
