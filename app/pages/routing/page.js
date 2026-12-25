"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Plus, Trash2 } from "lucide-react";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const compactInputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const readonlyCellClass =
  "flex h-11 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-700";
const labelClass = "ml-2 text-xs text-gray-500";

const getEmptyStep = () => ({
  processId: "",
  processName: "",
  machineId: "",
  laborId: "",
  setupTime: 0,
  duration: "",
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) =>
  value?._id?.toString?.() ||
  value?.$oid?.toString?.() ||
  (typeof value === "string" ? value : "") ||
  "";

const formatMoney = (value) =>
  Math.round(toNumber(value, 0)).toLocaleString("mn-MN");

const getStepUnitDuration = (step) => {
  return Math.max(0, toNumber(step.duration, 0));
};

export default function RoutingPage() {
  const [name, setName] = useState("");
  const [steps, setSteps] = useState([]);
  const [routings, setRoutings] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [processes, setProcesses] = useState([]);
  const [machines, setMachines] = useState([]);
  const [labors, setLabors] = useState([]);
  const [expandedId, setExpandedId] = useState(null);

  const processMap = useMemo(
    () =>
      processes.reduce((map, processItem) => {
        map[getId(processItem._id)] = processItem;
        return map;
      }, {}),
    [processes]
  );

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

    const [routingRes, processRes, machineRes, laborRes] = await Promise.all([
      fetch(`/api/routing?userId=${user.id}`),
      fetch(`/api/process?userId=${user.id}`),
      fetch(`/api/machine?userId=${user.id}`),
      fetch(`/api/labor?userId=${user.id}`),
    ]);

    const [routingJson, processJson, machineJson, laborJson] = await Promise.all([
      routingRes.json(),
      processRes.json(),
      machineRes.json(),
      laborRes.json(),
    ]);

    setRoutings(Array.isArray(routingJson) ? routingJson : []);
    setProcesses(Array.isArray(processJson) ? processJson : []);
    setMachines(Array.isArray(machineJson) ? machineJson : []);
    setLabors(Array.isArray(laborJson) ? laborJson : []);
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const getStepResources = (step) => {
    const machineId = getId(step.machineId);
    const laborId = getId(step.laborId);

    return {
      machine: step.machineId?.name ? step.machineId : machineMap[machineId],
      labor: step.laborId?.name ? step.laborId : laborMap[laborId],
    };
  };

  const getStepCost = (step) => {
    const { machine, labor } = getStepResources(step);
    const duration = getStepUnitDuration(step);
    const machineCost = ((machine?.costPerHour || 0) / 60) * duration;
    const laborCost = ((labor?.hourlyRate || 0) / 60) * duration;

    return machineCost + laborCost;
  };

  const getTotalDuration = (routingSteps = []) =>
    routingSteps.reduce((sum, step) => sum + getStepUnitDuration(step), 0);

  const getTotalCost = (routingSteps = []) =>
    routingSteps.reduce((sum, step) => sum + getStepCost(step), 0);

  const formTotalDuration = getTotalDuration(steps);
  const formTotalCost = getTotalCost(steps);

  const addStep = () => {
    setSteps((prev) => [...prev, getEmptyStep()]);
  };

  const updateStep = (index, field, value) => {
    setSteps((prev) =>
      prev.map((step, stepIndex) => {
        if (stepIndex !== index) return step;

        if (field === "processId") {
          const processItem = processMap[value];
          const defaultMachineId = getId(processItem?.defaultMachineId);
          const defaultLaborId = getId(processItem?.defaultLaborId);

          return {
            ...step,
            processId: value,
            processName: processItem?.name || "",
            machineId: defaultMachineId,
            laborId: defaultLaborId,
          };
        }

        return {
          ...step,
          [field]:
            ["setupTime", "duration"].includes(field)
              ? Math.max(0, toNumber(value, 0))
              : value,
        };
      })
    );
  };

  const removeStep = (index) => {
    setSteps((prev) => prev.filter((_, stepIndex) => stepIndex !== index));
  };

  const validateForm = () => {
    if (!name.trim()) return "Дамжлагын нэр шаардлагатай";
    if (steps.length === 0) return "Ядаж нэг процесс нэмнэ";

    for (const [index, step] of steps.entries()) {
      if (!step.processId) {
        return `${index + 1}-р процесст процесс сонгоно`;
      }

      const processItem = processMap[step.processId];
      const defaultMachineId = getId(processItem?.defaultMachineId);
      const defaultLaborId = getId(processItem?.defaultLaborId);

      if (!defaultMachineId && !defaultLaborId) {
        return `${index + 1}-р процессийн default төхөөрөмж эсвэл ажиллах хүчийг Process хуудсанд тохируулна`;
      }

      if (toNumber(step.duration, 0) <= 0) {
        return `${index + 1}-р процессийн хугацаа 0-ээс их байна`;
      }

    }

    return "";
  };

  const handleSave = async () => {
    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    const user = getUser();
    if (!user) return;
    const cleanedSteps = steps.map((step) => {
      const processItem = processMap[step.processId];

      return {
        ...step,
        processName: processItem?.name || step.processName,
        machineId: getId(processItem?.defaultMachineId),
        laborId: getId(processItem?.defaultLaborId),
      };
    });

    await fetch("/api/routing", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        name,
        steps: cleanedSteps,
      }),
    });

    handleCancel();
    fetchData();
  };

  const handleEdit = (routing) => {
    setName(routing.name || "");
    setSteps(
      (routing.steps || []).map((step) => ({
        processId: getId(step.processId),
        processName: step.processId?.name || step.processName || "",
        setupTime: step.setupTime || 0,
        duration: step.duration || "",
        machineId: getId(step.machineId),
        laborId: getId(step.laborId),
      }))
    );
    setEditingId(routing._id);
    setExpandedId(null);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    await fetch(`/api/routing?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleCancel = () => {
    setName("");
    setSteps([]);
    setEditingId(null);
    setExpandedId(null);
    setError("");
  };

  const total = routings.length;
  const durations = routings.map((routing) => getTotalDuration(routing.steps));
  const max = durations.length ? Math.max(...durations) : 0;
  const min = durations.length ? Math.min(...durations) : 0;

  return (
    <DashboardShell title="Дамжлага">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт дамжлага</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">
            {total}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-blue-100">Хамгийн урт</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {max.toLocaleString("mn-MN")} мин
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-emerald-100">Хамгийн богино</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {min.toLocaleString("mn-MN")} мин
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Дамжлага засах" : "Шинэ дамжлага"}
            </h2>
          </div>
        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_180px_220px]">
            <div>
              <label className={labelClass}>Нэр</label>
              <input
                placeholder="Жишээ: сандал үйлдвэрлэл"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Нэгж хугацаа</label>
              <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                {formTotalDuration.toLocaleString("mn-MN")} мин
              </div>
            </div>

            <div>
              <label className={labelClass}>Нэгж өртөг</label>
              <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                {formatMoney(formTotalCost)} ₮
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-800">Процессууд</h3>

              <button
                type="button"
                onClick={addStep}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-100 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Процесс нэмэх
              </button>
            </div>

            <div className="overflow-hidden p-4">
              {steps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Одоогоор процесс нэмээгүй байна.
                </div>
              ) : (
                <table className="w-full table-fixed text-sm">
                  <colgroup>
                    <col className="w-[18%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                    <col className="w-[11%]" />
                    <col className="w-[11%]" />
                    <col className="w-[14%]" />
                    <col className="w-[14%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                    <tr>
                      <th className="px-2 py-3 font-semibold">
                        <span className="ml-2">Процесс</span>
                      </th>
                      <th className="px-2 py-3 font-semibold">
                        <span className="ml-2">Төхөөрөмж</span>
                      </th>
                      <th className="px-2 py-3 font-semibold">
                        <span className="ml-2">Ажиллах хүч</span>
                      </th>
                      <th className="px-2 py-3 text-[11px] font-semibold">
                        Тохиргоо
                      </th>
                      <th className="px-2 py-3 text-[11px] font-semibold">
                        Хугацаа/ш
                      </th>
                      <th className="px-3 py-3 font-semibold">
                        Өртөг/ш
                      </th>
                      <th className="px-2 py-3 text-right font-semibold">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody>
                    {steps.map((step, index) => (
                      <tr key={index} className="border-t border-slate-200">
                        <td className="px-2 py-3">
                          <select
                            value={step.processId || ""}
                            onChange={(event) =>
                              updateStep(index, "processId", event.target.value)
                            }
                            className={`${compactInputClass} cursor-pointer`}
                          >
                            <option value="">Сонгохгүй</option>
                            {processes.map((processItem) => (
                              <option key={processItem._id} value={processItem._id}>
                                {processItem.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-3">
                          <div className={readonlyCellClass}>
                            {getStepResources(step).machine?.name || "-"}
                          </div>
                        </td>
                        <td className="px-2 py-3">
                          <div className={readonlyCellClass}>
                            {getStepResources(step).labor?.name || "-"}
                          </div>
                        </td>
                        <td className="px-1 py-3">
                          <input
                            type="number"
                            min="0"
                            placeholder="мин"
                            value={step.setupTime || ""}
                            onChange={(event) =>
                              updateStep(index, "setupTime", event.target.value)
                            }
                            className={compactInputClass}
                          />
                        </td>
                        <td className="px-1 py-3">
                          <input
                            type="number"
                            min="0"
                            placeholder="мин"
                            value={step.duration || ""}
                            onChange={(event) =>
                              updateStep(index, "duration", event.target.value)
                            }
                            className={compactInputClass}
                          />
                        </td>
                        <td className="px-2 py-3">
                          <div className="flex h-11 w-full items-center justify-end rounded-xl border border-slate-200 bg-slate-100 px-2 text-sm font-medium text-slate-900">
                            {formatMoney(getStepCost(step))} ₮
                          </div>
                        </td>
                        <td className="px-1 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeStep(index)}
                            className="inline-flex h-9 items-center justify-center rounded-lg px-2 text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label="Процесс устгах"
                          >
                            Хасах
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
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
                onClick={handleCancel}
                className="flex h-11 min-w-32 items-center justify-center rounded-xl border bg-slate-600 px-6 text-sm font-medium text-white transition hover:border-slate-700 hover:bg-slate-700 cursor-pointer"
              >
                Болих
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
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

        <div className="overflow-hidden">
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-[32%]" />
              <col className="w-[16%]" />
              <col className="w-[18%]" />
              <col className="w-[18%]" />
              <col className="w-[16%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Нэр</th>
                <th className="px-6 py-4 font-semibold">Дамжлага</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Нэгж хугацаа</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Нэгж өртөг</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {routings.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={5}>
                    Дамжлага бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                routings.map((routing) => {
                  const isExpanded = expandedId === routing._id;
                  const totalDuration = getTotalDuration(routing.steps || []);
                  const totalCost = getTotalCost(routing.steps || []);

                  return (
                    <Fragment key={routing._id}>
                      <tr
                        onClick={() =>
                          setExpandedId((prev) =>
                            prev === routing._id ? null : routing._id
                          )
                        }
                        className="border-t border-slate-200 transition hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-6 py-4 font-medium text-slate-900">
                          {routing.name || "-"}
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-700">
                          {(routing.steps || []).length}
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {totalDuration.toLocaleString("mn-MN")} мин
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {formatMoney(totalCost)} ₮
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-3">
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleEdit(routing);
                              }}
                              className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-blue-500" />
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDelete(routing._id);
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
                          <td colSpan={5} className="px-3 py-3">
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <table className="w-full table-fixed text-sm">
                                <colgroup>
                                  <col className="w-[26%]" />
                                  <col className="w-[18%]" />
                                  <col className="w-[18%]" />
                                  <col className="w-[10%]" />
                                  <col className="w-[12%]" />
                                  <col className="w-[16%]" />
                                </colgroup>
                                <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                                  <tr>
                                    <th className="px-3 py-3 font-semibold">Процесс</th>
                                    <th className="px-2 py-3 font-semibold">Төхөөрөмж</th>
                                    <th className="px-2 py-3 font-semibold">Ажиллах хүч</th>
                                    <th className="px-1 py-3 text-center text-[11px] font-semibold">Тохиргоо</th>
                                    <th className="px-1 py-3 text-center text-[11px] font-semibold">Хугацаа/ш</th>
                                    <th className="px-2 py-3 text-right font-semibold">Өртөг/ш</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {(routing.steps || []).map((step, index) => {
                                    const { machine, labor } = getStepResources(step);
                                    const stepCost = getStepCost(step);

                                    return (
                                      <tr
                                        key={index}
                                        className="border-t border-slate-100 first:border-t-0 hover:bg-slate-50"
                                      >
                                        <td className="px-3 py-3 font-medium text-slate-900">
                                          <p className="truncate" title={step.processId?.name || step.processName || `Дамжлага ${index + 1}`}>
                                            {step.processId?.name || step.processName || `Дамжлага ${index + 1}`}
                                          </p>
                                        </td>
                                        <td className="px-2 py-3 text-slate-600">
                                          <p className="truncate" title={machine?.name || "-"}>
                                            {machine?.name || "-"}
                                          </p>
                                        </td>
                                        <td className="px-2 py-3 text-slate-600">
                                          <p className="truncate" title={labor?.name || "-"}>
                                            {labor?.name || "-"}
                                          </p>
                                        </td>
                                        <td className="px-1 py-3 text-center text-slate-600 whitespace-nowrap">
                                          {toNumber(step.setupTime, 0).toLocaleString("mn-MN")} мин
                                        </td>
                                        <td className="px-1 py-3 text-center text-slate-600 whitespace-nowrap">
                                          {toNumber(step.duration, 0).toLocaleString("mn-MN")} мин
                                        </td>
                                        <td className="px-2 py-3 text-right text-slate-700 whitespace-nowrap">
                                          {formatMoney(stepCost)} ₮
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                                <tfoot className="border-t border-slate-200 bg-slate-50">
                                  <tr>
                                    <td className="px-3 py-3 font-semibold text-slate-900" colSpan={3}>
                                      Нэгж нийт
                                    </td>
                                    <td className="px-1 py-3 text-center font-semibold text-slate-900 whitespace-nowrap">
                                      -
                                    </td>
                                    <td className="px-1 py-3 text-center font-semibold text-slate-900 whitespace-nowrap">
                                      {totalDuration.toLocaleString("mn-MN")} мин
                                    </td>
                                    <td className="px-2 py-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                                      {formatMoney(totalCost)} ₮
                                    </td>
                                  </tr>
                                </tfoot>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
