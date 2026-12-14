"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast, Toaster } from "react-hot-toast";

function getInitialError(errorParam: string | null): string {
  if (!errorParam) return "";
  if (errorParam === "unauthorized_admin") {
    return "Access Denied: You do not have Admin clearance to view that portal.";
  }
  if (errorParam === "unauthorized_dev") {
    return "Access Denied: You must be a Developer to enter that portal.";
  }
  return "Authentication failed. Please try again.";
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(() =>
    getInitialError(searchParams.get("error"))
  );
  const [successMessage, setSuccessMessage] = useState(() =>
    searchParams.get("success") === "account_created"
      ? "Account and Stellar settlement wallet created! Sign in with your new credentials."
      : ""
  );
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const errorParam = searchParams.get("error");
    const successParam = searchParams.get("success");

    if (successParam === "account_created") {
      toast.success(
        "Account and Stellar settlement wallet created! Sign in with your new credentials."
      );
      router.replace("/login");
      return;
    }

    if (errorParam) {
      router.replace("/login");
    }
  }, [searchParams, router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");
    setIsLoading(true);

    try {
      const normalizedEmail = email.trim().toLowerCase();

      // 1. Fetch the user's role to determine which NextAuth instance to hit
      const roleRes = await fetch("/api/public/get-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail }),
      });

      const roleData = (await roleRes.json().catch(() => ({}))) as {
        role?: string;
        error?: string;
      };

      if (!roleRes.ok || !roleData.role) {
        if (roleRes.status === 403 && roleData.error) {
          throw new Error(roleData.error);
        }
        throw new Error("Invalid email or password");
      }

      const { role } = roleData;

      // 2. Determine the base path for this role's NextAuth instance
      const basePath = 
        role === "ADMIN" ? "/api/auth/admin" : 
        role === "DEVELOPER" ? "/api/auth/dev" : 
        "/api/auth/member";

      // 3. Fetch CSRF token from that instance
      const csrfRes = await fetch(`${basePath}/csrf`);
      const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

      // 4. Authenticate directly against that instance
      const loginRes = await fetch(`${basePath}/callback/credentials`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          email: normalizedEmail,
          password,
          csrfToken,
          json: "true",
        }),
      });

      const data = (await loginRes.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
      };

      let authError = data.error;
      if (!authError && data.url) {
        try {
          const parsedUrl = new URL(data.url, window.location.origin);
          authError = parsedUrl.searchParams.get("error") ?? undefined;
        } catch {
          // Ignore malformed redirect URL
        }
      }

      if (!loginRes.ok || authError) {
        throw new Error(authError || "Invalid email or password");
      }

      // 5. Navigate to the correct portal with a hard reload
      // This is REQUIRED because we are bypassing NextAuth's signIn() method.
      if (role === "ADMIN") {
        window.location.href = "/";
      } else if (role === "DEVELOPER") {
        window.location.href = "/developer/incidents";
      } else if (role === "MEMBER") {
        window.location.href = "/member";
      } else {
        window.location.href = "/";
      }

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-[#0d1321] text-[#dde2f6] min-h-screen flex flex-col items-center justify-center font-mono" style={{ fontFamily: "'JetBrains Mono', monospace" }}>
      <Toaster 
        position="top-center" 
        toastOptions={{ 
          style: { 
            background: '#1e293b', 
            color: '#f8fafc', 
            border: '1px solid #334155',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '13px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
            borderRadius: '8px',
            padding: '12px 16px',
          } 
        }} 
      />
      <main className="w-full flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-[#0d1321]">
        <div className="flex flex-col w-full max-w-7xl mx-auto overflow-hidden rounded-xl shadow-2xl bg-[#080e1c]">
          <div className="flex flex-col lg:flex-row w-full">
            
            {/* Left Side: 40% Width (Mesh Gradient & Brand Identity) */}
            <div className="relative w-full lg:w-[40%] bg-[#191f2e] flex flex-col justify-between p-8 lg:p-12 overflow-hidden min-h-[300px]">
              {/* Background Mesh & Circuit Pattern Simulation */}
              <div className="absolute inset-0 bg-gradient-to-br from-[#0A1128] via-[#1E293B] to-[#0d1321] opacity-90 z-0"></div>
              <div className="absolute inset-0 bg-[radial-gradient(#2563EB_1px,transparent_1px)] [background-size:16px_16px] opacity-10 z-0"></div>
              
              {/* Ambient Glow */}
              <div className="absolute -top-24 -left-24 w-96 h-96 bg-[#2563eb]/20 rounded-full blur-3xl z-0 pointer-events-none"></div>
              
              {/* Top Branding */}
              <div className="relative z-10 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#242a39] flex items-center justify-center p-2 shadow-inner">
                  <img 
                    className="w-full h-full object-contain" 
                    alt="SACCO Connect Logo"
                    src="https://lh3.googleusercontent.com/aida/AEtjO1XyGXZQWbag-9Cgn-WEDHxrhNJlNILFM1I8Xe0OJaS1n6gse-zoVxNMDGh8no4RYBY4LAQO8ZnqCe57y-axpIHbmu1MvHwWOa0J2hqIUjDAziIxmT_l5A5ax93FaYEuiJq08efeof-AgyYAnEkfYFYYFwY-rlAYGsCHUhJXFoT-XSJK6vVM5y7euw0slWj-t4OYnrsTv_-GdfJOsEv4j-fIc3J7IjGTuMfduDU_aYmQ" 
                  />
                </div>
                <span className="text-[18px] leading-[24px] font-semibold tracking-wider">SACCO Connect</span>
              </div>
              
              {/* Center Content / Mission */}
              <div className="relative z-10 my-auto py-8">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#242a39]/80 text-[#b4c5ff] mb-6 text-[11px] leading-[14px] font-medium tracking-[0.05em] border border-[#434655]/30">
                  <span style={{ color: '#22c55e' }}>●</span> ALL SYSTEMS OPERATIONAL
                </div>
                <h1 className="text-[32px] leading-[40px] font-bold tracking-[-0.02em] mb-4 text-[#dde2f6]">
                  Enterprise ITSM &amp; SLA Tracking
                </h1>
                <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0] max-w-sm">
                  High-throughput telemetry, automated incident response, and rigorous SLA compliance monitoring for mission-critical operations.
                </p>
              </div>
              
              {/* Bottom Security Badge */}
              <div className="relative z-10 pt-4 flex items-center gap-3 text-[#8d90a0] text-[11px] leading-[14px] font-medium tracking-[0.05em]">
                <svg className="w-4 h-4 text-[#b4c5ff]" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" />
                </svg>
                <span>SECURE TLS 1.3 // ISO-27001 COMPLIANT</span>
              </div>
            </div>

            {/* Right Side: 60% Width (Login Form) */}
            <div className="w-full lg:w-[60%] bg-[#080e1c] flex flex-col justify-center items-center p-6 sm:p-8 lg:p-16">
              <div className="w-full max-w-md mx-auto bg-[#191f2e]/80 border border-white/10 rounded-xl p-8 shadow-2xl" style={{ borderTop: '2px solid #10B981' }}>
                
                {/* Header */}
                <div className="mb-8">
                  <h2 className="text-[24px] leading-[32px] font-semibold tracking-[-0.01em] text-[#dde2f6] mb-2">Welcome back</h2>
                  <p className="text-[13px] leading-[20px] font-normal text-[#8d90a0]">Enter your credentials to access the enterprise console</p>
                </div>
                
                {successMessage && (
                  <div className="mb-6 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-sm">
                    {successMessage}
                  </div>
                )}

                {error && (
                  <div className="mb-6 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                  </div>
                )}
                
                {/* Form */}
                <form className="space-y-5" onSubmit={handleLogin}>

                  
                  {/* Email Address */}
                  <div className="space-y-2">
                    <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Email Address</label>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
                      </svg>
                      <input 
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10" 
                        placeholder="name@company.com" 
                        style={{ borderColor: '#2563EB', boxShadow: '0 0 0 2px rgba(37, 99, 235, 0.25)' }} 
                        type="email" 
                      />
                    </div>
                  </div>
                  
                  {/* Password */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[12px] leading-[16px] font-medium text-[#aeb9d0]">Password</label>
                      <a className="text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#b4c5ff] hover:underline" href="#">Forgot password?</a>
                    </div>
                    <div className="relative">
                      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8d90a0]" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
                      </svg>
                      <input 
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-[#242a39] text-[#dde2f6] text-[13px] leading-[20px] font-normal px-4 py-3 rounded-lg border border-[#434655]/50 focus:outline-none focus:border-[#b4c5ff] focus:ring-1 focus:ring-[#b4c5ff] transition-all placeholder:text-[#8d90a0]/50 pl-10 pr-16" 
                        placeholder="••••••••••••" 
                        type={showPassword ? "text" : "password"} 
                      />
                      <button
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#b4c5ff] hover:underline"
                        type="button"
                      >
                        {showPassword ? "HIDE" : "SHOW"}
                      </button>
                    </div>
                  </div>
                  
                  {/* Submit Button */}
                  <button 
                    disabled={isLoading}
                    className="w-full bg-[#2563eb] hover:bg-[#2563eb]/90 disabled:opacity-50 disabled:cursor-not-allowed text-[#eeefff] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg shadow-lg shadow-[#2563eb]/20 transition-all flex items-center justify-center gap-2 mt-2" 
                    type="submit"
                  >
                    <span>{isLoading ? "Signing in..." : "Sign In"}</span>
                    {!isLoading && (
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z" />
                      </svg>
                    )}
                  </button>
                  
                  <div className="pt-2 text-center">
                    <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">
                      Don&apos;t have an account? <Link href="/signup" className="text-[#b4c5ff] hover:underline font-medium tracking-[0.05em]">Sign Up</Link>
                    </p>
                  </div>
                  
                  <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                    <span className="flex-shrink mx-4 text-[11px] leading-[14px] font-medium tracking-[0.05em] text-[#8d90a0]">OR</span>
                    <div className="flex-grow border-t border-[#434655]/30"></div>
                  </div>
                  
                  <button className="w-full bg-[#242a39] hover:bg-[#2f3544] text-[#dde2f6] text-[13px] leading-[16px] font-medium py-3.5 px-4 rounded-lg border border-[#434655]/30 transition-all flex items-center justify-center gap-2" type="button">
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12.65 10C11.83 7.67 9.61 6 7 6c-3.31 0-6 2.69-6 6s2.69 6 6 6c2.61 0 4.83-1.67 5.65-4h3.35v4h4v-4h2v-4h-9zM7 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z" />
                    </svg>
                    <span>Sign in with Enterprise SSO</span>
                  </button>
                </form>
                
                {/* Footer Note */}
                <div className="mt-8 pt-6 border-t border-[#434655]/20 text-center">
                  <p className="text-[12px] leading-[16px] font-normal text-[#8d90a0]">Protected by Enterprise SSO and Multi-Factor Authentication.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0d1321]" />}>
      <LoginContent />
    </Suspense>
  );
}