import NextAuth from "next-auth";
import { adminAuthOptions } from "@/lib/auth";

const handler = NextAuth(adminAuthOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}
