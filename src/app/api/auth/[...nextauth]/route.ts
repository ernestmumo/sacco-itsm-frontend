import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

// NextAuth creates all the necessary endpoints under the hood:
// - POST /api/auth/signin
// - POST /api/auth/signout
// - GET /api/auth/session
// - GET /api/auth/providers

const handler = NextAuth(authOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}
