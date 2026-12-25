"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, UserRound } from "lucide-react";
import Sidebar from "@/components/sidebar";

export default function DashboardShell({ title, children }) {

  const router = useRouter();
  const [user, setUser] = useState(null);

  /* ================= AUTH CHECK ================= */
  useEffect(() => {
    const token = localStorage.getItem("token");
    const u = localStorage.getItem("user");

    if (!token || !u) {
      router.push("/pages/login");
      return;
    }

    try {
      const parsedUser = JSON.parse(u);
      const frame = window.requestAnimationFrame(() => setUser(parsedUser));

      return () => window.cancelAnimationFrame(frame);
    } catch {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      router.push("/pages/login");
    }
  }, [router]);

  /* ================= LOADING ================= */
  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <p className="text-sm font-medium text-slate-600">Түр хүлээнэ үү...</p>
        </div>
      </main>
    );
  }

  /* ================= LOGOUT ================= */
  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    router.push("/pages/login");
  };

  return (
    <main className="flex min-h-screen bg-slate-100">

      {/* ================= SIDEBAR ================= */}
      <Sidebar />

      {/* ================= CONTENT ================= */}
      <section className="ml-64 flex min-h-screen min-w-0 flex-1 flex-col">

        {/* ================= HEADER ================= */}
        <header className="sticky top-0 z-10 flex h-20 items-center overflow-hidden border-b border-slate-100 bg-white/95 px-8 backdrop-blur">
          <div className="pointer-events-none absolute inset-y-0 right-0 w-96 bg-[radial-gradient(circle_at_top_right,rgba(15,23,42,0.08),transparent_45%)]" />
          
          <div className="relative flex w-full min-w-0 items-center gap-5">

            {/* LEFT */}
            <h1 className="shrink-0 text-2xl font-semibold tracking-normal text-slate-950">
              {title}
            </h1>

            <div className="mt-1 hidden h-px min-w-0 flex-1 bg-gradient-to-r from-slate-400 via-slate-200 to-transparent md:block" />

            {/* RIGHT */}
            <div className="ml-auto flex shrink-0 items-center gap-5">
              <div className="flex h-11 items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3 shadow-sm">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <UserRound className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium leading-tight text-slate-400">
                    Хэрэглэгч
                  </p>
                  <p className="text-sm font-medium leading-tight text-slate-900">
                    {user.name || "Нэргүй"}
                  </p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex h-11 items-center gap-2 rounded-2xl bg-slate-200 px-4 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-300 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Гарах
              </button>
            </div>

          </div>

        </header>

        {/* ================= PAGE ================= */}
        <div className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-6">
          {children}
        </div>

      </section>

    </main>
  );
}
