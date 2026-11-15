"use client";

import { SessionProvider } from "next-auth/react";
import { usePathname } from "next/navigation";

export default function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  
  let basePath = "/api/auth/admin"; 
  if (pathname.startsWith("/member/") || pathname === "/member") {
    basePath = "/api/auth/member";
  } else if (pathname.startsWith("/developer/") || pathname === "/developer") {
    basePath = "/api/auth/dev";
  }

  return (
    <SessionProvider key={basePath} basePath={basePath}>
      {children}
    </SessionProvider>
  );
}
