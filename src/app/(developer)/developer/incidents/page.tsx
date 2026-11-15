import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { devAuthOptions } from "@/lib/auth";
import { redirect } from "next/navigation";

// ─── The Page (Server Component) ──────────────────────────────────────────────
export const dynamic = 'force-dynamic'; // Completely disable caching to guarantee real-time data sync

export default async function DeveloperIncidentsPage() {
  // 1. Authenticate & Authorize
  // We use NextAuth's getServerSession to get the currently logged-in user.
  // Because this is a Server Component, this happens securely on the server
  // before any HTML is sent to the browser.
  const session = await getServerSession(devAuthOptions);

  // Fallback protection: If there's no session, or somehow an Admin got past
  // the middleware, bounce them to login/unauthorized.
  if (!session?.user) {
    redirect("/login");
  }

  // 2. Fetch the Developer's Specific Workload
  // We don't fetch ALL tickets like the Admin dashboard does.
  // We specifically query Postgres for tickets where `assigneeId` matches
  // the ID of the developer who is currently logged in.
  // This is the core principle of Multi-Tenant or RBAC data isolation.
  const assignedTickets = await prisma.ticket.findMany({
    where: {
      assignee: { email: session.user?.email as string },
      // We only want to show tickets that are not fully closed.
      // If it's OPEN, IN_PROGRESS, or even RESOLVED (but not yet formally CLOSED by admin), show it.
      status: { not: "CLOSED" }
    },
    include: {
      // We JOIN the Vendor table so we can display the vendor name (e.g., "Safaricom")
      vendor: { select: { name: true, category: true } }
    },
    // Show the most recently updated tickets at the top
    orderBy: { updatedAt: "desc" }
  });

  // Calculate some quick stats for the UI
  const criticalCount = assignedTickets.filter((t) => t.severity === "CRITICAL").length;
  const openCount = assignedTickets.filter((t) => t.status === "OPEN" || t.status === "IN_PROGRESS").length;

  return (
    <div className="p-6 space-y-6 w-full">
      {/* ── Page Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-400 font-medium tracking-widest uppercase mb-1">
            Dev Portal / Active Workload
          </p>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            My Assigned Tickets
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Incidents escalated to you by the IT Operations team.
          </p>
        </div>
      </div>

      {/* ── Developer KPI Strip ──────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: "Active Tickets", value: openCount, color: "text-white" },
          { label: "Critical Priority", value: criticalCount, color: criticalCount > 0 ? "text-red-400" : "text-emerald-400" },
          { label: "Pending Verification", value: assignedTickets.length - openCount, color: "text-amber-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl p-4 shadow-lg"
            style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
          >
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-medium">{stat.label}</p>
            <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* ── The Ticket Kanban / List ─────────────────────────────────────────── */}
      <div
        className="bg-slate-800/70 backdrop-blur-md border border-slate-600/40 rounded-2xl overflow-hidden shadow-lg"
        style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.08)" }}
      >
        {assignedTickets.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-slate-200 font-semibold mb-1">Inbox Zero</p>
            <p className="text-slate-400 text-sm">You have no active incidents assigned to you.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-700/50">
            {assignedTickets.map((ticket) => (
              <Link
                key={ticket.id}
                // When they click, route them to the Developer's twin details page (Phase 2!)
                href={`/developer/incidents/${ticket.id}`}
                className="flex items-center justify-between p-5 hover:bg-violet-500/10 transition-colors group"
              >
                <div className="flex items-center gap-4">
                  {/* Severity Indicator Badge */}
                  <div className={`w-2 h-2 rounded-full ${
                    ticket.severity === 'CRITICAL' ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]' :
                    ticket.severity === 'MEDIUM' ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.8)]' :
                    'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)]'
                  }`} />
                  
                  <div>
                    <h3 className="text-sm font-bold text-slate-200 group-hover:text-violet-300 transition-colors">
                      {ticket.summary}
                    </h3>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400 font-mono">
                      <span className="text-slate-500">#{ticket.id.split('-')[0].toUpperCase()}</span>
                      <span>•</span>
                      <span className="text-violet-300/80">{ticket.vendor?.name || 'Member Request'}</span>
                      <span>•</span>
                      <span>Updated {new Date(ticket.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {/* Status Badge */}
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                    ticket.status === 'RESOLVED' ? 'bg-emerald-500/20 text-emerald-400' :
                    ticket.status === 'IN_PROGRESS' ? 'bg-amber-500/20 text-amber-400' :
                    'bg-blue-500/20 text-blue-400'
                  }`}>
                    {ticket.status.replace("_", " ")}
                  </span>
                  
                  {/* Hover Arrow */}
                  <svg className="w-5 h-5 text-slate-600 group-hover:text-violet-400 transition-colors transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
