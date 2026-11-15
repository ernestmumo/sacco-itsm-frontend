"use client";

import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/fetcher";
import { useState } from "react";
import { formatKsh } from "@/lib/utils";

export default function AdminMembersDirectoryPage() {
  const { data: members = [], error, isLoading } = useSWR("/api/admin/members", fetcher);
  const [searchQuery, setSearchQuery] = useState("");

  const filteredMembers = members.filter((m: any) => 
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    m.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.phoneNumber && m.phoneNumber.includes(searchQuery))
  );

  return (
    <div className="flex flex-col w-full">
      {/* Ambient Backdrop Glows */}
      <div className="relative w-full">
        <div className="absolute -top-12 left-1/4 w-96 h-96 rounded-full bg-blue-500/10 blur-[100px] pointer-events-none -z-10" />
        
        {/* Main Content Canvas */}
        <div
          className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden mb-6"
        >
          <div className="relative z-10 flex flex-col font-mono">
            
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold text-white tracking-tight">Member Directory</h1>
                <p className="text-sm text-slate-400 mt-1">Complete repository of all registered SACCO members.</p>
              </div>
              <div className="w-full md:w-72">
                <input 
                  type="text" 
                  placeholder="Search by name, email, or phone..." 
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-900/50 border border-slate-600 rounded-xl py-2 px-4 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Table */}
            <div className="bg-slate-900/40 rounded-2xl border border-slate-700/40 overflow-hidden shadow-inner">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-800/40 border-b border-slate-700/50 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-4">Member Name & Email</th>
                      <th className="px-5 py-4">Phone</th>
                      <th className="px-5 py-4 text-right">BOSA (Savings)</th>
                      <th className="px-5 py-4 text-right">FOSA (Liquidity)</th>
                      <th className="px-5 py-4 text-center">Txns</th>
                      <th className="px-5 py-4 text-center">Tickets</th>
                      <th className="px-5 py-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/30">
                    {isLoading ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-400">Loading members...</td></tr>
                    ) : error ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-red-400">Error loading members.</td></tr>
                    ) : filteredMembers.length === 0 ? (
                      <tr><td colSpan={7} className="px-5 py-8 text-center text-slate-400">No members found.</td></tr>
                    ) : (
                      filteredMembers.map((member: any) => (
                        <tr key={member.id} className="hover:bg-slate-800/30 transition-colors group">
                          <td className="px-5 py-4">
                            <div className="font-semibold text-white text-sm">{member.name}</div>
                            <div className="text-xs text-slate-500">{member.email}</div>
                          </td>
                          <td className="px-5 py-4 text-sm text-slate-300">
                            {member.phoneNumber || <span className="text-slate-600 italic">Not set</span>}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="text-emerald-400 font-medium text-sm">
                              {formatKsh(member.memberWallet?.depositsBalance || 0)}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <div className="text-fuchsia-400 font-medium text-sm">
                              {formatKsh(member.memberWallet?.withdrawableBalance || 0)}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span className="text-xs bg-slate-800 border border-slate-700 rounded-full px-2 py-0.5 text-slate-300">
                              {member._count.transactions}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-center">
                            <span className={`text-xs border rounded-full px-2 py-0.5 ${member._count.memberTickets > 0 ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' : 'bg-slate-800 border-slate-700 text-slate-400'}`}>
                              {member._count.memberTickets}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Link href={`/members/${member.id}`} className="text-blue-400 hover:text-blue-300 text-xs font-semibold px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 rounded transition-colors border border-blue-500/20 inline-block">
                              View 360
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
