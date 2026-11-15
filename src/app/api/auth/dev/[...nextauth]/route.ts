import NextAuth from "next-auth";
import { devAuthOptions } from "@/lib/auth";

const handler = NextAuth(devAuthOptions);

export async function GET(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}

export async function POST(req: Request, props: { params: Promise<{ nextauth: string[] }> }) {
  const params = await props.params;
  return handler(req, { params });
}
