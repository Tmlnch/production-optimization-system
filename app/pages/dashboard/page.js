"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { algorithmLabels } from "@/lib/algorithmLabels";

const formatMoney = (value) => `${Math.round(Number(value) || 0).toLocaleString()}₮`;
const formatNumber = (value) => Math.round(Number(value) || 0).toLocaleString();
const formatPercent = (value) => `${Math.round(Number(value) || 0)}%`;

const resourceTypeLabels = {
  machine: "Төхөөрөмж",
  labor: "Ажиллах хүч",
  material: "Түүхий эд",
};

const getUserId = () => {
  if (typeof window === "undefined") return "";

  const raw = localStorage.getItem("user");
  const user = raw ? JSON.parse(raw) : null;

  return user?.id || user?._id || "";
};

const formatDateTime = (value) => {
  if (!value) return "-";

  return new Date(value).toLocaleString("mn-MN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getBarColor = (percent) => {
  if (percent >= 95) return "bg-rose-500";
  if (percent >= 75) return "bg-amber-500";
  return "bg-emerald-500";
};

function SummaryCard({ label, value, hint, tone = "slate" }) {
  const toneClass = {
    slate:
      "border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white",
    blue: "border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 text-white",
    emerald:
      "border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 text-white",
    amber:
      "border-amber-900 bg-gradient-to-br from-amber-950 via-slate-900 to-orange-900 text-white",
  }[tone];

  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border p-4 shadow-sm ${toneClass}`}
    >
      <div className="min-w-0">
        <p className="text-sm font-medium text-white/75">{label}</p>
        {hint && <p className="mt-1 text-xs text-white/55">{hint}</p>}
      </div>
      <h3 className="shrink-0 text-2xl font-semibold tracking-tight">{value}</h3>
    </div>
  );
}

function MetricCard({ label, value, hint, tone = "slate" }) {
  const valueClass = {
    slate: "text-slate-950",
    green: "text-emerald-700",
    red: "text-rose-600",
    amber: "text-amber-700",
  }[tone];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium tracking-normal text-slate-500">{label}</p>
      <h3 className={`mt-2 text-lg font-semibold ${valueClass}`}>{value}</h3>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function ResourceUsageList({ items = [], bottleneck = null }) {
  if (!items.length && !bottleneck) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
        Хадгалсан төлөвлөгөөний нөөц ашиглалтын мэдээлэл алга байна.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bottleneck && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-xs font-medium text-amber-700">Саатлын цэг</p>
          <div className="mt-2 flex items-center justify-between gap-4">
            <p className="text-sm font-semibold text-slate-900">{bottleneck.name}</p>
            <p className="text-sm font-semibold text-amber-700">
              {formatPercent(bottleneck.percent)}
            </p>
          </div>
        </div>
      )}

      {items.map((item) => {
        const percent = Math.min(100, Number(item.percent) || 0);

        return (
          <div key={item.id}>
            <div className="mb-2 flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-medium text-slate-900">{item.name}</p>
                <p className="text-xs text-slate-400">
                  {resourceTypeLabels[item.type] || "Нөөц"}
                </p>
              </div>
              <p className="font-semibold text-slate-950">{formatPercent(item.percent)}</p>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${getBarColor(item.percent)}`}
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DataHealth({ items = [] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.path}
          className={`rounded-xl border p-4 transition hover:-translate-y-0.5 hover:shadow-md ${
            item.status === "ok"
              ? "border-slate-200 bg-white"
              : "border-amber-200 bg-amber-50"
          }`}
        >
          <p className="text-xs font-medium tracking-normal text-slate-500">{item.label}</p>
          <p className="mt-2 text-lg font-semibold text-slate-950">
            {formatNumber(item.count)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{item.message}</p>
        </Link>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const latestPlanRows = useMemo(
    () => (data?.latestPlan?.plan || []).slice(0, 6),
    [data]
  );

  useEffect(() => {
    const fetchData = async () => {
      const userId = getUserId();

      if (!userId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/dashboard?userId=${userId}`);
        const dashboard = await response.json();

        if (!response.ok) {
          throw new Error(dashboard.message || "Хяналтын самбар авахад алдаа гарлаа");
        }

        setData(dashboard);
      } catch (err) {
        setError(err.message || "Хяналтын самбар авахад алдаа гарлаа");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return (
      <DashboardShell title="Хяналтын самбар">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500 shadow-sm">
          Уншиж байна...
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="Хяналтын самбар">
      <div className="space-y-6">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="grid gap-3 xl:grid-cols-4">
          <SummaryCard
            label="Бүтээгдэхүүн"
            value={formatNumber(data?.summary?.products)}
            hint="Бүртгэлтэй нэр төрөл"
            tone="slate"
          />
          <SummaryCard
            label="Нийт эрэлт"
            value={formatNumber(data?.summary?.totalDemand)}
            hint="Оруулсан бүх эрэлт"
            tone="blue"
          />
          <SummaryCard
            label="Хадгалсан төлөвлөгөө"
            value={formatNumber(data?.summary?.savedPlans)}
            hint="Greedy / MILP үр дүн"
            tone="emerald"
          />
          <SummaryCard
            label="Календарь"
            value={formatNumber(data?.summary?.calendars)}
            hint="Ажиллах горим"
            tone="amber"
          />
        </div>

        <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Сүүлийн хадгалсан төлөвлөгөө
              </h2>
            </div>

            <div className="p-6">
              {data?.latestPlan ? (
                <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
                  <div className="rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 text-white shadow-sm">
                    <p className="text-sm font-medium text-white/70">Нийт ашиг</p>
                    <h3 className="mt-2 text-3xl font-semibold tracking-tight">
                      {formatMoney(data.latestPlan.totalProfit)} ₮
                    </h3>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white/80">
                        {algorithmLabels[data.latestPlan.algorithm] || "-"}
                      </span>
                      <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-white/80">
                        {formatNumber(data.latestPlan.producedUnits)} ш үйлдвэрлэх
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                    <MetricCard
                      label="Нийт зардал"
                      value={`${formatMoney(data.latestPlan.totalCost)} ₮`}
                      tone="red"
                    />
                    <MetricCard
                      label="Үүсгэсэн огноо"
                      value={formatDateTime(data.latestPlan.createdAt)}
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">
                  Одоогоор хадгалсан төлөвлөгөө алга байна.
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-4">
            <MetricCard
              label="Нийт бүтээгдэхүүний ашиг"
              value={`${formatMoney(data?.productStats?.totalProfit)} ₮`}
              tone="green"
              hint="Үнэ - өртгийн зөрүү"
            />
            <MetricCard
              label="Хамгийн ашигтай бүтээгдэхүүн"
              value={data?.productStats?.bestProduct?.name || "-"}
              hint={
                data?.productStats?.bestProduct
                  ? `${formatMoney(data.productStats.bestProduct.profit)} ₮`
                  : "Мэдээлэл алга"
              }
            />
            <MetricCard
              label="Хамгийн их эрэлттэй"
              value={data?.demandStats?.topDemand?.productName || "-"}
              hint={
                data?.demandStats?.topDemand
                  ? `${formatNumber(data.demandStats.topDemand.quantity)} ширхэг`
                  : "Мэдээлэл алга"
              }
            />
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
              <h2 className="text-lg font-semibold text-slate-900">
                Үйлдвэрлэлийн төлөвлөгөө
              </h2>
              <Link
                href="/pages/optimize"
                className="inline-flex h-10 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-100"
              >
                Оновчлол руу очих
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] table-fixed text-sm">
                <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">Бүтээгдэхүүн</th>
                    <th className="px-6 py-3 text-right font-medium">Эрэлт</th>
                    <th className="px-6 py-3 text-right font-medium">Үйлдвэрлэх</th>
                    <th className="px-6 py-3 text-right font-medium">Зардал</th>
                    <th className="px-6 py-3 text-right font-medium">Ашиг</th>
                  </tr>
                </thead>
                <tbody>
                  {latestPlanRows.map((row) => (
                    <tr key={row.productId} className="border-t border-slate-200">
                      <td className="px-6 py-4 font-medium text-slate-900">{row.name}</td>
                      <td className="px-6 py-4 text-right text-slate-600">
                        {formatNumber(row.demand)}
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-950">
                        {formatNumber(row.quantity)}
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-rose-600">
                        {formatMoney(row.totalCost)} ₮
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-emerald-700">
                        {formatMoney(row.totalProfit)} ₮
                      </td>
                    </tr>
                  ))}
                  {!latestPlanRows.length && (
                    <tr>
                      <td colSpan="5" className="px-6 py-10 text-center text-slate-500">
                        Хадгалсан үйлдвэрлэлийн төлөвлөгөө алга байна.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-6">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50 p-6">
                <h2 className="text-lg font-semibold text-slate-900">Нөөц ашиглалт</h2>
              </div>
              <div className="p-6">
                <ResourceUsageList
                  items={data?.resourceUsage || []}
                  bottleneck={data?.latestPlan?.bottleneck || null}
                />
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-200 bg-slate-50 p-6">
                <h2 className="text-lg font-semibold text-slate-900">
                  Үндсэн бүртгэлүүд
                </h2>
              </div>
              <div className="p-6">
                <DataHealth items={data?.dataHealth || []} />
              </div>
            </div>
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
