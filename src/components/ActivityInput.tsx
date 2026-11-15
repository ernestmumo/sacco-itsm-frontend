"use client";

import { useState, useTransition } from "react";
import { postCommentAction } from "@/app/(dashboard)/incidents/actions";

export function ActivityInput({ ticketId, contextRole = "ADMIN" }: { ticketId: string, contextRole?: "ADMIN" | "DEVELOPER" | "MEMBER" }) {
  const [content, setContent] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handlePost = async () => {
    if (!content.trim()) return;

    startTransition(async () => {
      await postCommentAction(ticketId, content, isPublic, contextRole);
      setContent("");
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handlePost();
    }
  };

  return (
    <div className="mt-4 pt-3 border-t border-slate-700/60 flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <label className="flex items-center gap-2 cursor-pointer group">
          <input 
            type="checkbox" 
            checked={isPublic} 
            onChange={(e) => setIsPublic(e.target.checked)}
            className="w-3.5 h-3.5 rounded border-slate-600 bg-slate-800 text-blue-500 focus:ring-blue-500/50 focus:ring-offset-0 focus:ring-1"
          />
          <span className={`text-[10px] uppercase font-bold tracking-wider transition-colors ${isPublic ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-400'}`}>
            {isPublic ? 'Public Reply to Member' : 'Internal Note Only'}
          </span>
        </label>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isPending}
          placeholder={isPublic ? "Write a message to the member..." : "Add internal resolution note..."}
          className="bg-slate-900/60 border border-slate-700/50 text-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:border-blue-500 flex-1 placeholder-slate-500 disabled:opacity-50"
        />
      <button 
        onClick={handlePost}
        disabled={isPending || !content.trim()}
        className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-2 rounded-xl transition-all disabled:opacity-50 flex items-center justify-center min-w-[60px]"
      >
        {isPending ? (
          <svg className="animate-spin h-3.5 w-3.5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        ) : (
          "Post"
        )}
      </button>
      </div>
    </div>
  );
}
