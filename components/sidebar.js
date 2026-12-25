"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Hammer,
  Package,
  GitBranch,
  Layers,
  BarChart3,
  Cpu,
  CalendarDays,
  Factory,
  FileText,
  ListChecks
} from "lucide-react";

export default function Sidebar() {

  const pathname = usePathname();

  const isActive = (path) => pathname === path;

  const itemClass = (path) =>
    `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all
    ${isActive(path)
      ? "bg-slate-800 text-white shadow-lg shadow-slate-950/20 font-medium before:absolute before:left-0 before:top-2 before:bottom-2 before:w-1 before:rounded-r-full before:bg-white before:content-['']"
      : "text-slate-400 hover:bg-slate-900 hover:text-white"
    }`;

  const iconClass = (path) =>
    `w-4 h-4 ${isActive(path)
      ? "text-white"
      : "text-slate-500 group-hover:text-white"
    }`;

  const iconBoxClass = (path) =>
    `flex h-8 w-8 items-center justify-center rounded-lg transition
    ${isActive(path)
      ? "bg-slate-900"
      : "bg-slate-800/60 group-hover:bg-slate-800"
    }`;

  return (
    <div className="fixed left-0 top-0 flex h-screen w-64 flex-col bg-slate-950">

      {/* HEADER */}
      <div className="flex h-20 items-center border-b border-slate-800 px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-lg shadow-slate-950/30 ring-1 ring-slate-700">
            <Factory className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-white">
              Үйлдвэрлэлийн төлөвлөлт
            </h1>
          </div>
        </div>
      </div>

      {/* MENU */}
      <div className="flex-1 overflow-y-auto px-3 py-4">

        {/* ҮНДСЭН */}
        <div className="space-y-1">
          <Link href="/pages/dashboard" className={itemClass("/pages/dashboard")}>
            <span className={iconBoxClass("/pages/dashboard")}>
              <LayoutDashboard className={iconClass("/pages/dashboard")} />
            </span>
            Хяналтын самбар
          </Link>
        </div>

        {/* АЖЛЫН УРСГАЛ */}
        <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-3">
          <Link href="/pages/machine" className={itemClass("/pages/machine")}>
            <span className={iconBoxClass("/pages/machine")}>
              <Hammer className={iconClass("/pages/machine")} />
            </span>
            Тоног төхөөрөмж
          </Link>

          <Link href="/pages/labor" className={itemClass("/pages/labor")}>
            <span className={iconBoxClass("/pages/labor")}>
              <Users className={iconClass("/pages/labor")} />
            </span>
            Ажиллах хүч
          </Link>

          <Link href="/pages/calendar" className={itemClass("/pages/calendar")}>
            <span className={iconBoxClass("/pages/calendar")}>
              <CalendarDays className={iconClass("/pages/calendar")} />
            </span>
            Үйлдвэрлэлийн календарь
          </Link>

          <Link href="/pages/material" className={itemClass("/pages/material")}>
            <span className={iconBoxClass("/pages/material")}>
              <Layers className={iconClass("/pages/material")} />
            </span>
            Түүхий эд
          </Link>

          <Link href="/pages/process" className={itemClass("/pages/process")}>
            <span className={iconBoxClass("/pages/process")}>
              <ListChecks className={iconClass("/pages/process")} />
            </span>
            Процесс
          </Link>

          <Link href="/pages/routing" className={itemClass("/pages/routing")}>
            <span className={iconBoxClass("/pages/routing")}>
              <GitBranch className={iconClass("/pages/routing")} />
            </span>
            Дамжлага
          </Link>

          <Link href="/pages/product" className={itemClass("/pages/product")}>
            <span className={iconBoxClass("/pages/product")}>
              <Package className={iconClass("/pages/product")} />
            </span>
            Бүтээгдэхүүн
          </Link>

          <Link href="/pages/demand" className={itemClass("/pages/demand")}>
            <span className={iconBoxClass("/pages/demand")}>
              <BarChart3 className={iconClass("/pages/demand")} />
            </span>
            Эрэлт
          </Link>
        </div>
        {/* АНАЛИЗ */}
        <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-3">
          <Link href="/pages/optimize" className={itemClass("/pages/optimize")}>
            <span className={iconBoxClass("/pages/optimize")}>
              <Cpu className={iconClass("/pages/optimize")} />
            </span>
            Оновчлол
          </Link>

          <Link href="/pages/report" className={itemClass("/pages/report")}>
            <span className={iconBoxClass("/pages/report")}>
              <FileText className={iconClass("/pages/report")} />
            </span>
            Тайлан
          </Link>
        </div>

      </div>

    </div>
  );
}
