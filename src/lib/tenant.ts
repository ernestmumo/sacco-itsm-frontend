import { getServerSession, type NextAuthOptions } from "next-auth";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  adminAuthOptions,
  devAuthOptions,
  memberAuthOptions,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { AppRole } from "@/types/next-auth";

export type TenantRole = AppRole;

export interface TenantContext {
  userId: string;
  email: string;
  name: string;
  phoneNumber: string | null;
  role: TenantRole;
  saccoId: string;
  saccoName: string;
  saccoSlug: string;
  treasuryPublicKey: string;
}

export class TenantUnauthorizedError extends Error {
  readonly statusCode: 401 | 403;

  constructor(message: string, statusCode: 401 | 403 = 401) {
    super(message);
    this.name = "TenantUnauthorizedError";
    this.statusCode = statusCode;
  }
}

export function getAuthOptionsForRole(role: TenantRole): NextAuthOptions {
  switch (role) {
    case "ADMIN":
      return adminAuthOptions;
    case "DEVELOPER":
      return devAuthOptions;
    case "MEMBER":
      return memberAuthOptions;
  }
}

export async function getTenantContext(
  requiredRole: TenantRole
): Promise<TenantContext> {
  const session = await getServerSession(getAuthOptionsForRole(requiredRole));

  if (!session?.user?.id || !session.user.saccoId) {
    throw new TenantUnauthorizedError("Authentication required.", 401);
  }

  if (session.user.role !== requiredRole) {
    throw new TenantUnauthorizedError(
      `Forbidden: ${requiredRole} privileges required.`,
      403
    );
  }

  // Live DB verification: resolves live treasuryPublicKey and immediately revokes inactive SACCOs or removed users
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      name: true,
      phoneNumber: true,
      role: true,
      saccoId: true,
      sacco: {
        select: {
          id: true,
          name: true,
          slug: true,
          stellarPublicKey: true,
          isActive: true,
        },
      },
    },
  });

  if (!user) {
    throw new TenantUnauthorizedError("User session is no longer valid.", 401);
  }

  if (user.role !== requiredRole || user.saccoId !== session.user.saccoId) {
    throw new TenantUnauthorizedError(
      `Forbidden: ${requiredRole} tenant context mismatch.`,
      403
    );
  }

  if (!user.sacco || !user.sacco.isActive) {
    throw new TenantUnauthorizedError(
      "Your SACCO workspace is inactive. Contact platform support.",
      403
    );
  }

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    phoneNumber: user.phoneNumber,
    role: user.role as TenantRole,
    saccoId: user.sacco.id,
    saccoName: user.sacco.name,
    saccoSlug: user.sacco.slug,
    treasuryPublicKey: user.sacco.stellarPublicKey,
  };
}

export async function requireTenantPageSession(
  requiredRole: TenantRole
): Promise<TenantContext> {
  try {
    return await getTenantContext(requiredRole);
  } catch (error) {
    if (error instanceof TenantUnauthorizedError) {
      if (requiredRole === "ADMIN") {
        redirect("/login?error=unauthorized_admin");
      }
      if (requiredRole === "DEVELOPER") {
        redirect("/login?error=unauthorized_dev");
      }
      redirect("/login");
    }
    throw error;
  }
}

export function toTenantErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof TenantUnauthorizedError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode }
    );
  }
  return null;
}
