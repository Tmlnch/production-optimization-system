"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Trash2 } from "lucide-react";

const getInitialForm = () => ({
  availableTime: 8,
  parallelUnits: 1,
  costPerHour: 0,
  equipmentPrice: 0,
  electricityPrice: 0,
  powerKw: 0,
  maintenanceCost: 0,
  lifetimeHours: 0,
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const calculateElectricityCostPerHour = (machine) =>
  toNumber(machine.powerKw, 0) * toNumber(machine.electricityPrice, 0);

const calculateDepreciationCostPerHour = (machine) => {
  const lifetimeHours = toNumber(machine.lifetimeHours, 0);

  if (lifetimeHours <= 0) return 0;

  return (
    (toNumber(machine.equipmentPrice, 0) +
      toNumber(machine.maintenanceCost, 0)) /
    lifetimeHours
  );
};

const calculateAutoCostPerHour = (machine) =>
  Number(
    (
      calculateElectricityCostPerHour(machine) +
      calculateDepreciationCostPerHour(machine)
    ).toFixed(2)
  );

const formatMoney = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 2,
  });

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";

export default function MachinePage() {
  const [data, setData] = useState([]);
  const [form, setForm] = useState(getInitialForm);
  const [editingId, setEditingId] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const autoCostPerHour = calculateAutoCostPerHour(form);
  const electricityCostPerHour = calculateElectricityCostPerHour(form);
  const depreciationCostPerHour = calculateDepreciationCostPerHour(form);
  const finalCostPerHour = showAdvanced
    ? autoCostPerHour
    : toNumber(form.costPerHour, 0);

  const getUser = useCallback(() => {
    const u = localStorage.getItem("user");
    return u ? JSON.parse(u) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const res = await fetch(`/api/machine?userId=${user.id}`);
    const json = await res.json();
    if (res.ok) setData(json);
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const resetForm = () => {
    setForm(getInitialForm());
    setShowAdvanced(false);
    setEditingId(null);
  };

  const updateNumberField = (field, value, min = 0, max = Infinity) => {
    const number = Math.min(max, Math.max(min, toNumber(value, min)));

    setForm((prev) => ({
      ...prev,
      [field]: number,
    }));
  };

  const handleSubmit = async () => {
    const user = getUser();
    if (!user) return;

    const method = editingId ? "PUT" : "POST";

    await fetch("/api/machine", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        type: "machine",
        ...form,
        availableTime: toNumber(form.availableTime, 8),
        parallelUnits: Math.max(1, Math.floor(toNumber(form.parallelUnits, 1))),
        advancedCost: showAdvanced,
        costPerHour: finalCostPerHour,
      }),
    });

    resetForm();
    fetchData();
  };

  const handleDelete = async (id) => {
    await fetch(`/api/machine?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleEdit = (item) => {
    setForm({
      ...getInitialForm(),
      ...item,
      availableTime: item.availableTime ?? 8,
      parallelUnits: item.parallelUnits ?? 1,
    });
    setShowAdvanced(Boolean(item.advancedCost));
    setEditingId(item._id);
  };

  const totalTypes = data.length;
  const totalUnits = data.reduce(
    (sum, machine) => sum + Math.max(1, Math.floor(toNumber(machine.parallelUnits, 1))),
    0
  );
  const avgCost =
    totalTypes > 0
      ? Math.round(
          data.reduce((sum, machine) => sum + (machine.costPerHour || 0), 0) /
            totalTypes
        )
      : 0;
  const totalTime = data.reduce(
    (sum, machine) =>
      sum +
      (machine.availableTime ?? 8) *
        Math.max(1, Math.floor(toNumber(machine.parallelUnits, 1))),
    0
  );

  return (
    <DashboardShell title="Тоног төхөөрөмж">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт төхөөрөмж</p>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-semibold tracking-tight text-white">{totalUnits}</h2>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-blue-100">Дундаж өртөг/цаг</p>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              {formatMoney(avgCost)} ₮
            </h2>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-emerald-100">Нийт ажиллах цаг/өдөр</p>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-white">
              {totalTime} цаг
            </h2>
          </div>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Төхөөрөмж засах" : "Шинэ төхөөрөмж"}
            </h2>
          </div>

        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_180px_220px_220px]">
            <div>
              <label className={labelClass}>Нэр</label>
              <input
                placeholder="Жишээ: зүсэгч машин"
                value={form.name || ""}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Тоо ширхэг</label>
              <input
                type="number"
                min="1"
                placeholder="1"
                value={form.parallelUnits ?? 1}
                onChange={(e) =>
                  updateNumberField("parallelUnits", e.target.value, 1)
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Ажиллах боломжит цаг/өдөр
              </label>
              <input
                type="number"
                min="0"
                max="24"
                placeholder="0-24 цаг/өдөр"
                value={form.availableTime ?? 8}
                onChange={(e) =>
                  updateNumberField("availableTime", e.target.value, 0, 24)
                }
                className={inputClass}
              />
            </div>

            {showAdvanced ? (
              <div>
                <label className={labelClass}>Өртөг/цаг</label>
                <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                  {formatMoney(autoCostPerHour)} ₮
                </div>
              </div>
            ) : (
              <div>
                <label className={labelClass}>Өртөг/цаг</label>
                <input
                  placeholder="₮/цаг"
                  type="number"
                  min="0"
                  value={form.costPerHour || ""}
                  onChange={(e) =>
                    updateNumberField("costPerHour", e.target.value, 0)
                  }
                  className={inputClass}
                />
              </div>
            )}
          </div>

          <div className="mt-4">
            <label className="ml-4 inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={showAdvanced}
                onChange={(e) => setShowAdvanced(e.target.checked)}
                className="h-4 w-4 accent-slate-900 cursor-pointer"
              />
              Нарийвчилсан өртөг тооцох
            </label>
          </div>

          {showAdvanced && (
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-800">
                  Өртгийн задаргаа
                </h3>
              </div>

              <div className="p-4">
                <div className="grid gap-4 md:grid-cols-5">
                  <div>
                    <label className={labelClass}>Төхөөрөмжийн үнэ</label>
                    <input
                      type="number"
                      min="0"
                      value={form.equipmentPrice || ""}
                      onChange={(e) =>
                        updateNumberField("equipmentPrice", e.target.value, 0)
                      }
                      className={inputClass}
                      placeholder="₮"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Тогны үнэ</label>
                    <input
                      type="number"
                      min="0"
                      value={form.electricityPrice || ""}
                      onChange={(e) =>
                        updateNumberField("electricityPrice", e.target.value, 0)
                      }
                      className={inputClass}
                      placeholder="₮/кВтц"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Чадал</label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={form.powerKw || ""}
                      onChange={(e) =>
                        updateNumberField("powerKw", e.target.value, 0)
                      }
                      className={inputClass}
                      placeholder="кВт"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Засвар үйлчилгээ</label>
                    <input
                      type="number"
                      min="0"
                      value={form.maintenanceCost || ""}
                      onChange={(e) =>
                        updateNumberField("maintenanceCost", e.target.value, 0)
                      }
                      className={inputClass}
                      placeholder="₮"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Ашиглалтын нийт цаг</label>
                    <input
                      type="number"
                      min="0"
                      value={form.lifetimeHours || ""}
                      onChange={(e) =>
                        updateNumberField("lifetimeHours", e.target.value, 0)
                      }
                      className={inputClass}
                      placeholder="Жишээ: 20000"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-end gap-3">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="flex h-11 min-w-32 items-center justify-center rounded-xl border bg-slate-600 px-6 text-sm font-medium text-white transition hover:border-slate-700 hover:bg-slate-700 cursor-pointer"
            >
                Болих
              </button>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              className="flex h-11 min-w-32 items-center justify-center rounded-xl border bg-slate-800 px-6 text-sm font-medium text-white transition hover:border-slate-900 hover:bg-slate-900 cursor-pointer"
            >
              {editingId ? "Шинэчлэх" : "Хадгалах"}
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 p-6">
          <h2 className="text-lg font-semibold text-slate-900">Жагсаалт</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed text-sm">
            <colgroup>
              <col className="w-[26%]" />
              <col className="w-[14%]" />
              <col className="w-[18%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Нэр</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Тоо</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Боломжит цаг/өдөр</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Өртөг/цаг</th>
                <th className="px-6 py-4 font-semibold">Тооцоолол</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>

            <tbody>
              {data.map((item) => {
                const electricityCost = item.advancedCost
                  ? calculateElectricityCostPerHour(item)
                  : null;
                const depreciationCost = item.advancedCost
                  ? calculateDepreciationCostPerHour(item)
                  : null;

                const isExpanded = expandedId === item._id;

                return (
                  <Fragment key={item._id}>
                    <tr
                      onClick={() =>
                        setExpandedId((prev) =>
                          prev === item._id ? null : item._id
                        )
                      }
                      className="border-t border-slate-200 transition hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {item.name}
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-700 whitespace-nowrap">
                        {item.parallelUnits ?? 1} ш
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-700 whitespace-nowrap">
                        {item.availableTime ?? 8} цаг
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                        {formatMoney(item.costPerHour)} ₮
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                          {item.advancedCost ? "Нарийвчилсан" : "Энгийн"}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handleEdit(item);
                            }}
                            className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-blue-500" />
                          </button>

                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              handleDelete(item._id);
                            }}
                            className="rounded-lg border border-red-100 p-2 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="border-t border-slate-200 bg-slate-50">
                        <td colSpan={6} className="px-6 py-5">
                          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                            <div className="grid gap-0 md:grid-cols-4">
                              <div className="border-b border-slate-200 px-5 py-4 md:border-b-0 md:border-r">
                                <p className="text-xs text-slate-400">Тогны зардал/цаг</p>
                                <p className="mt-1 font-medium text-slate-900">
                                  {item.advancedCost
                                    ? `${formatMoney(electricityCost)} ₮`
                                    : "-"}
                                </p>
                              </div>
                              <div className="border-b border-slate-200 px-5 py-4 md:border-b-0 md:border-r">
                                <p className="text-xs text-slate-400">Элэгдэл/цаг</p>
                                <p className="mt-1 font-medium text-slate-900">
                                  {item.advancedCost
                                    ? `${formatMoney(depreciationCost)} ₮`
                                    : "-"}
                                </p>
                              </div>
                              <div className="border-b border-slate-200 px-5 py-4 md:border-b-0 md:border-r">
                                <p className="text-xs text-slate-400">Төхөөрөмжийн үнэ</p>
                                <p className="mt-1 font-medium text-slate-900">
                                  {item.advancedCost
                                    ? `${formatMoney(item.equipmentPrice)} ₮`
                                    : "-"}
                                </p>
                              </div>
                              <div className="px-5 py-4">
                                <p className="text-xs text-slate-400">Ашиглалтын нийт цаг</p>
                                <p className="mt-1 font-medium text-slate-900">
                                  {item.advancedCost
                                    ? `${formatMoney(item.lifetimeHours)} цаг`
                                    : "-"}
                                </p>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
