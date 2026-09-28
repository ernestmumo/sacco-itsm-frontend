"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { Save, CheckCircle } from "lucide-react";

export default function ProfilePage() {
  const [preferences, setPreferences] = useState({
    alertInAppCritical: true,
    alertEmailCritical: true,
    alertInAppHigh: true,
    alertEmailHigh: true,
    alertInAppMedium: true,
    alertEmailMedium: false,
    alertInAppLow: false,
    alertEmailLow: false,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetch("/api/user/preferences")
      .then(res => res.json())
      .then(data => {
        if (!data.error) {
          setPreferences({
            alertInAppCritical: data.alertInAppCritical ?? true,
            alertEmailCritical: data.alertEmailCritical ?? true,
            alertInAppHigh: data.alertInAppHigh ?? true,
            alertEmailHigh: data.alertEmailHigh ?? true,
            alertInAppMedium: data.alertInAppMedium ?? true,
            alertEmailMedium: data.alertEmailMedium ?? false,
            alertInAppLow: data.alertInAppLow ?? false,
            alertEmailLow: data.alertEmailLow ?? false,
          });
        }
        setIsLoading(false);
      })
      .catch(() => setIsLoading(false));
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/user/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences)
      });
      if (res.ok) {
        toast.success("Preferences saved successfully!");
      } else {
        toast.error("Failed to save preferences.");
      }
    } catch (error) {
      toast.error("An error occurred while saving.");
    }
    setIsSaving(false);
  };

  const Toggle = ({ 
    checked, 
    field, 
    disabled = false 
  }: { 
    checked: boolean, 
    field: keyof typeof preferences, 
    disabled?: boolean 
  }) => (
    <div className="flex justify-center">
      <div 
        onClick={() => {
          if (!disabled) {
            setPreferences(prev => ({ ...prev, [field]: !prev[field] }));
          }
        }}
        className={`relative w-10 h-5 rounded-full transition-all ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:ring-2'} ${checked ? 'bg-emerald-500 ring-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.3)]' : 'bg-slate-700 ring-slate-600'}`}
      >
        <div className={`absolute top-0.5 w-4 h-4 rounded-full shadow-sm transition-all ${checked ? 'right-1 bg-white' : 'left-1 bg-slate-400'}`} />
      </div>
    </div>
  );

  return (
    <div className="flex flex-col w-full font-mono">
      {/* Top Header / Breadcrumb Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Link
              href="/"
              className="hover:text-blue-400 transition-colors flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              Dashboard
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold">My Profile</span>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Account Settings & Preferences
          </h2>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6">
        <div className="flex-1 space-y-6">
          {/* Identity Card */}
          <div className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-lg">
            <div className="flex flex-col md:flex-row gap-8 items-start">
              <div className="flex flex-col items-center gap-3">
                <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-[0_0_20px_rgba(59,130,246,0.3)] flex items-center justify-center text-white text-3xl font-bold">
                  AU
                </div>
                <div className="text-center">
                  <h3 className="text-white font-bold text-sm tracking-wide">
                    Admin User
                  </h3>
                  <span className="text-[10px] text-blue-300 bg-blue-500/20 border border-blue-500/30 px-2 py-0.5 rounded-full mt-1 inline-block">
                    System Admin
                  </span>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-6 w-full">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                      Primary Email
                    </label>
                    <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" />
                      VERIFIED
                    </span>
                  </div>
                  <div className="bg-slate-900/50 border border-slate-700/60 rounded-lg px-3 py-2 text-slate-300 text-xs">
                    admin@saccoconnect.co.ke
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                    Agent Timezone
                  </label>
                  <select className="w-full bg-slate-900/50 border border-slate-700/60 rounded-lg px-3 py-2 text-slate-300 text-xs appearance-none outline-none focus:border-blue-500/50">
                    <option>Africa/Nairobi (EAT)</option>
                    <option>UTC (Coordinated Universal Time)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Alert Routing Matrix */}
          <div className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl p-6 shadow-lg relative overflow-hidden">
            <div className="mb-4">
              <h3 className="text-sm font-bold text-white tracking-wide">
                Personal Alert Routing Matrix
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Configure which communication channels trigger based on incident severity.
              </p>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[500px] border border-slate-700/60 rounded-xl overflow-hidden bg-slate-900/40">
                {/* Matrix Header */}
                <div className="grid grid-cols-12 gap-4 px-5 py-3 border-b border-slate-700/60 bg-slate-800/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <div className="col-span-4">INCIDENT SEVERITY</div>
                  <div className="col-span-4 text-center">IN-APP PUSH</div>
                  <div className="col-span-4 text-center">EMAIL NOTIFICATION</div>
                </div>

                {isLoading ? (
                  <div className="p-8 text-center text-xs text-slate-400 animate-pulse">Loading preferences...</div>
                ) : (
                  <>
                    {/* Critical Row */}
                    <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                      <div className="col-span-4 flex items-center gap-2">
                        <span className="bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                          CRITICAL
                        </span>
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertInAppCritical} field="alertInAppCritical" disabled={true} />
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertEmailCritical} field="alertEmailCritical" disabled={true} />
                      </div>
                    </div>

                    {/* High Row */}
                    <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                      <div className="col-span-4 flex items-center gap-2">
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                          HIGH
                        </span>
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertInAppHigh} field="alertInAppHigh" />
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertEmailHigh} field="alertEmailHigh" />
                      </div>
                    </div>

                    {/* Medium Row */}
                    <div className="grid grid-cols-12 gap-4 px-5 py-4 border-b border-slate-700/40 items-center hover:bg-slate-800/30 transition-colors">
                      <div className="col-span-4 flex items-center gap-2">
                        <span className="bg-blue-500/20 text-blue-300 border border-blue-500/30 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                          MEDIUM
                        </span>
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertInAppMedium} field="alertInAppMedium" />
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertEmailMedium} field="alertEmailMedium" />
                      </div>
                    </div>

                    {/* Low Row */}
                    <div className="grid grid-cols-12 gap-4 px-5 py-4 items-center hover:bg-slate-800/30 transition-colors">
                      <div className="col-span-4 flex items-center gap-2">
                        <span className="bg-slate-700/50 text-slate-300 border border-slate-600/50 px-2 py-1 rounded text-xs font-semibold w-full text-center">
                          LOW
                        </span>
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertInAppLow} field="alertInAppLow" />
                      </div>
                      <div className="col-span-4">
                        <Toggle checked={preferences.alertEmailLow} field="alertEmailLow" />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <span className="text-[10px] text-blue-400/80 flex items-center gap-1.5 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                Critical push and email alerts are locked to 'ON' by global system policy.
              </span>
              <button 
                onClick={handleSave}
                disabled={isLoading || isSaving}
                className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold px-5 py-2 rounded-lg shadow-lg hover:shadow-blue-500/25 transition-all flex items-center gap-2"
              >
                {isSaving ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Saving...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Save className="w-4 h-4" /> Save Profile Preferences
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}