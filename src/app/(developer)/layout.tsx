import DevSidebar from "@/components/DevSidebar";
import { Toaster } from "react-hot-toast";
import { requireTenantPageSession } from "@/lib/tenant";

// The Developer Portal Layout is the master shell that wraps every single
// page inside the /(developer)/ route group. It is the structural twin of
// the Admin DashboardLayout, but it mounts DevSidebar instead of Sidebar.
// This one component swap is what gives the entire Developer Portal
// its separate identity while sharing the exact same visual language.
export default async function DeveloperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const tenant = await requireTenantPageSession("DEVELOPER");
  return (
    // The outermost div is the full-screen canvas.
    // "min-h-screen" guarantees it stretches to at least the full viewport height,
    // even if the page content is very short.
    //
    // "bg-slate-50" is a very light warm gray — the same base background as the
    // Admin Portal. Both portals feel like they live in the same design system.
    //
    // "font-mono" sets JetBrains Mono as the default font for all text inside
    // this layout, flowing down to every child page via CSS inheritance.
    //
    // "overflow-x-hidden" prevents horizontal scrollbars from appearing if any
    // child element accidentally bleeds out of the viewport.
    //
    // "antialiased" enables subpixel font smoothing — this is what makes text
    // look crisp and premium on high-resolution screens (like MacBook Retinas).
    //
    // "selection:bg-violet-500 selection:text-white" customizes the text highlight
    // color. In the Admin Portal, selected text has a blue highlight. Here, it's
    // violet — reinforcing the Developer Portal identity even in micro-details.
    <div className="min-h-screen bg-slate-50 font-mono relative overflow-x-hidden text-slate-800 antialiased selection:bg-violet-500 selection:text-white">

      {/* ── Toast Notification Provider ─────────────────────────────────────────
          The <Toaster /> component from react-hot-toast sets up an invisible
          portal that listens for toast() function calls anywhere in the app.
          
          "position='top-right'" anchors all toast notifications to the
          top-right corner of the screen, which is a UX convention that avoids
          covering the main content area.
          
          The toastOptions style overrides the default white toast with a dark
          slate background and white text — matching our dark terminal aesthetic
          instead of the library's bright white default.
      ─────────────────────────────────────────────────────────────────────── */}
      <Toaster
        position="top-right"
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

      {/* ── Ambient Background Blur Orbs ─────────────────────────────────────────
          These three divs create the subtle, ambient glowing orbs visible in
          the background of every portal page. They use a technique called
          "CSS blur orbs" — a div with a background color and an enormous
          blur radius creates a soft, atmospheric glow effect.
          
          "fixed inset-0" anchors this container to the viewport so the orbs
          stay in the same position as the user scrolls — they are part of the
          "environment", not the content.
          
          "pointer-events-none" is critical: it makes the orb divs completely
          invisible to mouse events. Without this, the orbs would intercept
          all clicks in their (enormous) area and make buttons unclickable.
          
          "z-0" pushes the orbs behind all content (z-index: 0).
          
          The violet/purple orbs replace the blue/emerald/indigo orbs from the
          Admin Portal. This is the ambient color shift that makes the Developer
          Portal feel "cooler" and more technical at a subliminal level.
      ─────────────────────────────────────────────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-[550px] h-[550px] rounded-full bg-violet-400/20 blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-[600px] h-[600px] rounded-full bg-purple-400/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-32 left-1/4 w-[650px] h-[650px] rounded-full bg-indigo-400/10 blur-[140px] pointer-events-none" />
      </div>

      {/* ── DevSidebar ───────────────────────────────────────────────────────────
          This is the single most important architectural decision in this file.
          
          In the Admin Portal layout, this line reads: <Sidebar />
          Here, it reads: <DevSidebar />
          
          That one component swap is what separates the two portals entirely.
          The DevSidebar is "fixed" positioned inside its own CSS, so it floats
          on the left side of the screen independently of this layout's flex/grid.
          This means it renders correctly no matter how deep a developer navigates.
      ─────────────────────────────────────────────────────────────────────── */}
      <DevSidebar
        saccoName={tenant.saccoName}
        saccoSlug={tenant.saccoSlug}
        userName={tenant.name}
      />

      {/* ── Main Content Canvas ──────────────────────────────────────────────────
          The <main> tag is a semantic HTML5 landmark element.
          Screen readers and accessibility tools use it to identify the primary
          content region of the page — it should appear exactly once per page.
          
          "mt-14" — margin-top of 56px. Unlike the Admin Portal which has a
          Header bar (requiring mt-28), the Developer Portal has NO top Header.
          Developers are engineers; they don't need the "New Ticket" button or
          the vendor quick-search bar. The slimmer top margin reclaims that space.
          
          "ml-[288px]" — a custom margin-left of 288px. This is precisely the
          width of the DevSidebar (256px / w-64) plus its left gap (16px / left-4)
          plus 16px of breathing room. Without this margin, the main content
          would render hidden behind the sidebar.
          
          "mr-4 mb-4" — 16px margins on the right and bottom, matching the
          sidebar's own right and bottom gaps to create a consistent floating
          frame effect around all content.
          
          "relative z-10" — positions the main content above the z-0 ambient
          orbs, ensuring the orbs stay decorative background elements and never
          overlap interactive content.
          
          {children} is the React "slot" pattern. Whatever page Next.js is
          rendering (e.g., /developer/page.tsx, /developer/api-keys/page.tsx)
          gets injected here at runtime. The layout acts as a persistent frame;
          only the children swap out as the developer navigates between pages.
      ─────────────────────────────────────────────────────────────────────── */}
      {/* ── Main Content Area ──────────────────────────────────────────────────
          The outer <div> establishes the page positioning (same margins as before).
          Inside it, the "Widget Canvas" is the dark frosted glass slab that
          all content sits on top of — exactly like the analytics page.
          
          The inner content (children) then renders INSIDE this glass container,
          and each individual widget card uses a second, slightly more opaque
          glass layer on top, creating the layered depth effect you see in the
          analytics page.
      ─────────────────────────────────────────────────────────────────────── */}
      <div className="mt-14 ml-[288px] mr-4 mb-4 relative z-10">

        {/* ── The Dark Glassmorphism Widget Canvas ────────────────────────────
            This is the exact same outer container from analytics/page.tsx.
            
            "bg-slate-800/50"   — dark slate at 50% opacity, revealing the
                                  violet orbs glowing through from behind.
            "backdrop-blur-2xl" — applies a very strong CSS blur to everything
                                  behind this element. This is what creates the
                                  "frosted glass" effect — the background is not
                                  hidden, it's blurred through the panel.
            "border border-slate-500/40" — a thin, semi-transparent border that
                                  catches the ambient light and creates the
                                  "glassy edge" highlight you see on the screen.
            "rounded-3xl"       — very rounded corners (24px) for a premium,
                                  modern card shape.
            "shadow-[...]"      — a custom deep shadow for elevation.
            "inset 0 1px 0 rgba(255,255,255,0.1)" — the critical secret:
                                  this inset box-shadow adds a 1px bright line
                                  along the TOP EDGE of the panel, simulating
                                  light reflecting off glass from above.
        ─────────────────────────────────────────────────────────────────── */}
        <div
          className="bg-slate-800/50 backdrop-blur-2xl border border-slate-500/40 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden min-h-[calc(100vh-5rem)]"
          style={{
            boxShadow:
              "0 20px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)",
          }}
        >
          {/* Inner Ambient Glow Orbs — these sit INSIDE the canvas and add
              depth to the dark glass surface itself. The violet orbs match
              the Developer Portal's identity color. */}
          <div className="absolute -top-10 -right-10 w-96 h-96 rounded-full bg-violet-600/10 blur-[120px] pointer-events-none" />
          <div className="absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-purple-500/10 blur-[90px] pointer-events-none" />

          {/* "relative z-10" ensures all page content renders ABOVE the
              inner glow orbs, which are positioned absolutely at z-0. */}
          <div className="relative z-10">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
