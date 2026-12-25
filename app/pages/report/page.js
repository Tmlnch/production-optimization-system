"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { algorithmLabels } from "@/lib/algorithmLabels";

const getUser = () => {
  if (typeof window === "undefined") return null;

  const raw = localStorage.getItem("user");
  return raw ? JSON.parse(raw) : null;
};

const getUserId = () => {
  const user = getUser();
  return user?.id || user?._id || "";
};

const formatMoney = (value) =>
  `${Math.round(Number(value) || 0).toLocaleString("mn-MN")} ₮`;

const formatNumber = (value) =>
  (Number(value) || 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 2,
  });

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

const getResourceValue = (resource = {}, value) => {
  const unit = resource.unit || "";

  if (resource.type === "machine" || resource.type === "labor") {
    return `${formatNumber(value)} мин`;
  }

  return `${formatNumber(value)} ${unit}`;
};

const sectionClass = "break-inside-avoid border border-slate-300 bg-white";
const sectionHeaderClass = "border-b border-slate-300 bg-slate-100 px-3 py-2";
const tableClass = "w-full border-collapse text-[10.5px]";
const thClass = "border border-slate-300 bg-slate-100 px-2 py-1.5 font-semibold";
const tdClass = "border border-slate-300 px-2 py-1.5";

const StatCard = ({ label, value, tone = "slate" }) => {
  const toneClass = {
    slate: "text-slate-950",
    emerald: "text-emerald-700",
    rose: "text-rose-700",
    amber: "text-amber-700",
  }[tone];

  return (
    <div className="border border-slate-300 px-2.5 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-sm font-semibold tabular-nums ${toneClass}`}>{value}</p>
    </div>
  );
};

function PlanSelector({ plans = [], selectedPlanId, onSelect }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">Хадгалсан төлөвлөгөө сонгох</h2>
        </div>
        <select
          value={selectedPlanId}
          onChange={(event) => onSelect(event.target.value)}
          className="h-11 min-w-80 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100"
        >
          {plans.map((plan) => (
            <option key={plan._id} value={plan._id}>
              {plan.name}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}

function ProductReport({ plan = [] }) {
  return (
    <section className={sectionClass}>
      <div className={sectionHeaderClass}>
        <h3 className="text-sm font-semibold text-slate-950">Бүтээгдэхүүний тайлан</h3>
      </div>
      <div>
        <table className={tableClass}>
          <thead className="text-left text-slate-600">
            <tr>
              <th className={thClass}>Бүтээгдэхүүн</th>
              <th className={thClass}>Эрэлт</th>
              <th className={thClass}>Үйлдвэрлэх</th>
              <th className={thClass}>Дутуу</th>
              <th className={thClass}>Нэгж ашиг</th>
              <th className={thClass}>Нийт ашиг</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((row) => (
              <tr key={row.productId || row.name}>
                <td className={`${tdClass} font-medium text-slate-900`}>{row.name}</td>
                <td className={`${tdClass} tabular-nums text-slate-600`}>{formatNumber(row.demand)}</td>
                <td className={`${tdClass} font-semibold tabular-nums text-slate-950`}>{formatNumber(row.quantity)}</td>
                <td className={`${tdClass} tabular-nums text-amber-700`}>{formatNumber(row.unmet)}</td>
                <td className={`${tdClass} tabular-nums text-slate-600`}>{formatMoney(row.unitProfit)}</td>
                <td className={`${tdClass} font-semibold tabular-nums text-emerald-700`}>
                  {formatMoney(row.totalProfit)}
                </td>
              </tr>
            ))}
            {!plan.length && (
              <tr>
                <td colSpan="6" className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                  Бүтээгдэхүүний мөр алга байна.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ResourceReport({ resources = [] }) {
  return (
    <section className={sectionClass}>
      <div className={sectionHeaderClass}>
        <h3 className="text-sm font-semibold text-slate-950">Нөөц ашиглалтын тайлан</h3>
      </div>
      <div>
        <table className={tableClass}>
          <thead className="text-left text-slate-600">
            <tr>
              <th className={thClass}>Нөөц</th>
              <th className={thClass}>Төрөл</th>
              <th className={thClass}>Ашигласан</th>
              <th className={thClass}>Боломжит</th>
              <th className={thClass}>Үлдэгдэл</th>
              <th className={thClass}>Хувь</th>
            </tr>
          </thead>
          <tbody>
            {resources.map((resource) => (
              <tr key={resource.id || resource.name}>
                <td className={`${tdClass} font-medium text-slate-900`}>{resource.name}</td>
                <td className={`${tdClass} text-slate-600`}>{resource.label || resource.type}</td>
                <td className={`${tdClass} tabular-nums text-slate-700`}>{getResourceValue(resource, resource.used)}</td>
                <td className={`${tdClass} tabular-nums text-slate-700`}>{getResourceValue(resource, resource.capacity)}</td>
                <td className={`${tdClass} tabular-nums text-slate-700`}>{getResourceValue(resource, resource.left)}</td>
                <td className={`${tdClass} font-semibold tabular-nums text-slate-950`}>{formatNumber(resource.percent)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CuttingReport({ report }) {
  const materials = report?.materials || [];
  const summary = report?.summary || {};

  if (!materials.length) return null;

  return (
    <section className={sectionClass}>
      <div className={sectionHeaderClass}>
        <h3 className="text-sm font-semibold text-slate-950">Хавтан зүсэлтийн тайлан</h3>
      </div>
      <div className="grid grid-cols-4 gap-2 border-b border-slate-300 p-3">
        <StatCard label="Шинэ хавтан" value={formatNumber(summary.newSheetCount)} />
        <StatCard label="Үлдэгдэл ашигласан" value={`${formatNumber(summary.reusedPartArea)} м²`} tone="emerald" />
        <StatCard label="Үлдэгдэл" value={`${formatNumber(summary.remainingOffcutArea)} м²`} tone="amber" />
        <StatCard label="Эцсийн хаягдал" value={`${formatNumber(summary.totalWasteArea)} м²`} tone="rose" />
      </div>
      <div>
        <table className={tableClass}>
          <thead className="text-left text-slate-600">
            <tr>
              <th className={thClass}>Материал</th>
              <th className={thClass}>Хавтан</th>
              <th className={thClass}>Эд анги</th>
              <th className={thClass}>Ашигласан талбай</th>
              <th className={thClass}>Хаягдал</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((row) => (
              <tr key={row.materialId || row.materialName}>
                <td className={`${tdClass} font-medium text-slate-900`}>{row.materialName}</td>
                <td className={`${tdClass} text-slate-600`}>
                  {formatNumber(row.newSheetCount)} ш · {formatNumber(row.newSheetArea)} м²
                </td>
                <td className={`${tdClass} tabular-nums text-slate-700`}>{formatNumber(row.partCount)}</td>
                <td className={`${tdClass} tabular-nums text-slate-700`}>{formatNumber(row.actualPartArea)} м²</td>
                <td className={`${tdClass} font-semibold tabular-nums text-rose-600`}>{formatNumber(row.wasteArea)} м²</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ReportPage() {
  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan._id === selectedPlanId) || plans[0],
    [plans, selectedPlanId]
  );

  const fetchPlans = useCallback(async () => {
    const userId = getUserId();

    if (!userId) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/production-plan?userId=${userId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Тайлангийн өгөгдөл авахад алдаа гарлаа");
      }

      const list = Array.isArray(data) ? data : [];
      setPlans(list);
      setSelectedPlanId((current) => current || list[0]?._id || "");
    } catch (err) {
      setError(err.message || "Тайлангийн өгөгдөл авахад алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  return (
    <DashboardShell title="Тайлан">
      <style jsx global>{`
        @media print {
          @page {
            size: A4;
            margin: 12mm;
          }

          body {
            background: white !important;
          }

          aside,
          header {
            display: none !important;
          }

          main,
          section {
            margin: 0 !important;
          }
        }
      `}</style>
      <div className="space-y-5">
        <PlanSelector
          plans={plans}
          selectedPlanId={selectedPlan?._id || ""}
          onSelect={setSelectedPlanId}
        />

        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Тайлангийн өгөгдөл ачаалж байна...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && !selectedPlan && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            Хадгалсан optimization төлөвлөгөө алга байна.
          </div>
        )}

        {selectedPlan && (
          <div className="mx-auto w-full max-w-[210mm] bg-white p-8 text-slate-900 shadow-sm ring-1 ring-slate-300 print:max-w-none print:p-0 print:shadow-none print:ring-0">
          <div className="min-h-[297mm] space-y-3 text-[11px]">
            <section className="border-b-2 border-slate-900 pb-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-center text-xl font-bold uppercase tracking-wide text-slate-950">
                    Үйлдвэрлэлийн төлөвлөгөөний тайлан
                  </h2>
                  <p className="mt-2 text-sm font-semibold text-slate-800">{selectedPlan.name}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Календарь: {selectedPlan.calendarName || "-"} · Арга: {algorithmLabels[selectedPlan.algorithm] || selectedPlan.algorithm} · Огноо: {formatDateTime(selectedPlan.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 print:hidden"
                >
                  Хэвлэх
                </button>
              </div>
            </section>

            <div className="grid grid-cols-6 gap-1.5">
              <StatCard label="Нийт орлого" value={formatMoney(selectedPlan.totalRevenue)} />
              <StatCard label="Нийт өртөг" value={formatMoney(selectedPlan.totalCost)} />
              <StatCard label="Нийт ашиг" value={formatMoney(selectedPlan.totalProfit)} tone="emerald" />
              <StatCard label="Алдагдсан ашиг" value={formatMoney(selectedPlan.lostProfit)} tone="rose" />
              <StatCard label="Үйлдвэрлэх" value={`${formatNumber(selectedPlan.producedUnits)} ш`} />
              <StatCard
                label="Дутуу"
                value={`${formatNumber((selectedPlan.demandedUnits || 0) - (selectedPlan.producedUnits || 0))} ш`}
                tone="amber"
              />
            </div>

            <ProductReport plan={selectedPlan.plan || []} />
            <ResourceReport resources={selectedPlan.resourceUsage || []} />
            <CuttingReport report={selectedPlan.cuttingReport} />
          </div>
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
