"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Trash2 } from "lucide-react";

const getInitialForm = () => ({
  name: "",
  defaultMachineId: "",
  defaultLaborId: "",
});

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";

const getId = (value) =>
  value?._id?.toString?.() ||
  value?.$oid?.toString?.() ||
  (typeof value === "string" ? value : "") ||
  "";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const formatMoney = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 2,
  });

export default function ProcessPage() {
  const [data, setData] = useState([]);
  const [machines, setMachines] = useState([]);
  const [labors, setLabors] = useState([]);
  const [form, setForm] = useState(getInitialForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");

  const machineMap = useMemo(
    () =>
      machines.reduce((map, machine) => {
        map[getId(machine._id)] = machine;
        return map;
      }, {}),
    [machines]
  );

  const laborMap = useMemo(
    () =>
      labors.reduce((map, labor) => {
        map[getId(labor._id)] = labor;
        return map;
      }, {}),
    [labors]
  );

  const getUser = useCallback(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const [processRes, machineRes, laborRes] = await Promise.all([
      fetch(`/api/process?userId=${user.id}`),
      fetch(`/api/machine?userId=${user.id}`),
      fetch(`/api/labor?userId=${user.id}`),
    ]);

    const [processJson, machineJson, laborJson] = await Promise.all([
      processRes.json(),
      machineRes.json(),
      laborRes.json(),
    ]);

    setData(Array.isArray(processJson) ? processJson : []);
    setMachines(Array.isArray(machineJson) ? machineJson : []);
    setLabors(Array.isArray(laborJson) ? laborJson : []);
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const resetForm = () => {
    setForm(getInitialForm());
    setEditingId(null);
    setError("");
  };

  const getDefaultResources = (item) => {
    const machineId = getId(item.defaultMachineId);
    const laborId = getId(item.defaultLaborId);

    return {
      machine: item.defaultMachineId?.name ? item.defaultMachineId : machineMap[machineId],
      labor: item.defaultLaborId?.name ? item.defaultLaborId : laborMap[laborId],
    };
  };

  const getProcessCostPerHour = (item) => {
    const { machine, labor } = getDefaultResources(item);

    return toNumber(machine?.costPerHour, 0) + toNumber(labor?.hourlyRate, 0);
  };

  const handleSubmit = async () => {
    const user = getUser();
    const name = form.name.trim();

    if (!user) return;

    if (!name) {
      setError("Процессийн нэр шаардлагатай");
      return;
    }

    const method = editingId ? "PUT" : "POST";

    const response = await fetch("/api/process", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        ...form,
        name,
      }),
    });
    const result = await response.json();

    if (!response.ok) {
      setError(result.message || "Процесс хадгалахад алдаа гарлаа");
      return;
    }

    resetForm();
    fetchData();
  };

  const handleEdit = (item) => {
    setForm({
      name: item.name || "",
      defaultMachineId: getId(item.defaultMachineId),
      defaultLaborId: getId(item.defaultLaborId),
    });
    setEditingId(item._id);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    await fetch(`/api/process?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const total = data.length;
  const processCosts = data.map((item) => ({
    ...item,
    costPerHour: getProcessCostPerHour(item),
  }));
  const highestCostProcess = processCosts.reduce((best, item) => {
    if (!best || item.costPerHour > best.costPerHour) return item;
    return best;
  }, null);
  const lowestCostProcess = processCosts.reduce((best, item) => {
    if (!best || item.costPerHour < best.costPerHour) return item;
    return best;
  }, null);

  return (
    <DashboardShell title="Процесс">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт процесс</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">{total}</h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-blue-100">Хамгийн өндөр өртөгтэй</p>
            <p className="mt-1 max-w-40 truncate text-xs text-blue-200">
              {highestCostProcess?.name || "Процесс байхгүй"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(highestCostProcess?.costPerHour)} ₮
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-emerald-100">Хамгийн бага өртөгтэй</p>
            <p className="mt-1 max-w-40 truncate text-xs text-emerald-200">
              {lowestCostProcess?.name || "Процесс байхгүй"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(lowestCostProcess?.costPerHour)} ₮
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingId ? "Процесс засах" : "Шинэ процесс"}
          </h2>
        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_240px_240px]">
            <div>
              <label className={labelClass}>Нэр</label>
              <input
                placeholder="Жишээ: Хавтан зүсэх"
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Төхөөрөмж</label>
              <select
                value={form.defaultMachineId}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultMachineId: event.target.value,
                  }))
                }
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Сонгохгүй</option>
                {machines.map((machine) => (
                  <option key={machine._id} value={machine._id}>
                    {machine.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Ажиллах хүч</label>
              <select
                value={form.defaultLaborId}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    defaultLaborId: event.target.value,
                  }))
                }
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Сонгохгүй</option>
                {labors.map((labor) => (
                  <option key={labor._id} value={labor._id}>
                    {labor.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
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
              <col className="w-[30%]" />
              <col className="w-[22%]" />
              <col className="w-[22%]" />
              <col className="w-[14%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Процесс</th>
                <th className="px-6 py-4 font-semibold">Төхөөрөмж</th>
                <th className="px-6 py-4 font-semibold">Ажиллах хүч</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Өртөг/цаг</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={5}>
                    Процесс бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                data.map((item) => {
                  const { machine, labor } = getDefaultResources(item);
                  const costPerHour = getProcessCostPerHour(item);

                  return (
                    <tr key={item._id} className="border-t border-slate-200 transition hover:bg-slate-50">
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {item.name}
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        {machine?.name || "-"}
                      </td>
                      <td className="px-6 py-4 text-slate-600">
                        {labor?.name || "-"}
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                        {formatMoney(costPerHour)} ₮
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={() => handleEdit(item)}
                            className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-blue-500" />
                          </button>

                          <button
                            onClick={() => handleDelete(item._id)}
                            className="rounded-lg border border-red-100 p-2 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
