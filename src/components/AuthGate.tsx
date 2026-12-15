"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabaseClient";

interface AuthGateProps {
  children: React.ReactNode;
  requireSuperAdmin?: boolean;
  allowOnboarding?: boolean;
}

let globalIsAuthed = false;

export default function AuthGate({ children, requireSuperAdmin = false, allowOnboarding = false }: AuthGateProps) {
  const [checking, setChecking] = useState(() => !globalIsAuthed);

  useEffect(() => {
    const checkAuth = async () => {
      if (requireSuperAdmin) {
        const res = await fetch("/api/superadmin/session");
        if (!res.ok) {
          window.location.href = "/superadmin";
          return;
        }
        globalIsAuthed = true;
        setChecking(false);
        return;
      }

      // 1. Validate server-side httpOnly signed session (`presivox_session`)
      try {
        let authHeaders: Record<string, string> = {};
        try {
          const supabase = getSupabaseBrowserClient();
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (session?.access_token) {
            authHeaders = { Authorization: `Bearer ${session.access_token}` };
          }
        } catch {}

        const res = await fetch("/api/auth/profile", { headers: authHeaders });

        if (!res.ok) {
          const next = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `/login?next=${next}`;
          return;
        }

        const profile = await res.json();

        if (profile.companyId) {
          localStorage.setItem("selectedCompanyId", profile.companyId);
        }
        if (profile.user?.email) {
          localStorage.setItem("adminEmail", profile.user.email);
        }

        if (profile.needsOnboarding && !allowOnboarding && profile.role !== "SUPER_ADMIN") {
          window.location.href = "/onboarding";
          return;
        }

        globalIsAuthed = true;
        setChecking(false);
      } catch (err) {
        console.error("AuthGate verification error:", err);
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login?next=${next}`;
      }
    };

    checkAuth();
  }, [allowOnboarding, requireSuperAdmin]);

  if (checking) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-secondary)",
          background: "var(--bg-primary)",
        }}
      >
        <Loader2 className="animate-spin" size={34} />
      </div>
    );
  }

  return <>{children}</>;
}
