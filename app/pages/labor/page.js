"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Trash2 } from "lucide-react";

const createMember = () => ({
  name: "",
  availableTime: 8,
  hourlyRate: 0,
});

const getInitialForm = () => ({
  laborType: "worker",
  name: "",
  availableTime: 8,
  hourlyRate: 0,
  members: [createMember()],
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const clamp = (value, min, max = Infinity) =>
  Math.min(max, Math.max(min, value));

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";

const labelClass = "ml-2 text-xs text-gray-500";

const compactInputClass =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";

const normalizeLaborTypeValue = (value) => {
  const type = typeof value === "string" ? value.trim().toLowerCase() : "";

  if (["team", "bag", "баг"].includes(type)) return "team";
  if (["worker", "employee", "ajiltan", "ажилтан"].includes(type)) {
    return "worker";
  }

  return "";
};

const getLaborType = (labor = {}) => {
  const normalizedType = normalizeLaborTypeValue(labor.laborType);

  if (normalizedType) return normalizedType;

  const hasTeamMembers =
    Array.isArray(labor.members) && labor.members.length > 1;
  const firstMember = Array.isArray(labor.members) ? labor.members[0] : null;
  const hasDifferentMemberName =
    Boolean(firstMember?.name) &&
    Boolean(labor.name) &&
    firstMember.name.trim() !== labor.name.trim();

  return labor.isGroup === true || hasTeamMembers || hasDifferentMemberName
    ? "team"
    : "worker";
};

const normalizeMembers = (labor = {}) => {
  if (Array.isArray(labor.members) && labor.members.length > 0) {
    return labor.members.map((member) => ({
      name: member.name || "-",
      availableTime: toNumber(member.availableTime ?? member.hoursPerWorker, 0),
      hourlyRate: toNumber(member.hourlyRate, 0),
    }));
  }

  return [
    {
      name: labor.name || "-",
      availableTime: toNumber(labor.availableTime ?? labor.hoursPerWorker, 8),
      hourlyRate: toNumber(labor.hourlyRate, 0),
    },
  ];
};

const getMemberTotals = (members = []) =>
  members.reduce(
    (totals, member) => {
      const hours = clamp(toNumber(member.availableTime, 0), 0, 24);
      const rate = toNumber(member.hourlyRate, 0);

      return {
        availableTime: totals.availableTime + hours,
        totalHourlyCost: totals.totalHourlyCost + rate,
        workerCount: totals.workerCount + 1,
      };
    },
    { availableTime: 0, totalHourlyCost: 0, workerCount: 0 }
  );

const getLaborTotals = (labor = {}) => {
  const members = normalizeMembers(labor);
  const totals = getMemberTotals(members);

  return {
    members,
    availableTime: toNumber(labor.availableTime, totals.availableTime),
    totalHourlyCost: toNumber(labor.totalHourlyCost ?? labor.hourlyRate, totals.totalHourlyCost),
    workerCount: totals.workerCount,
  };
};

const formatMoney = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 2,
  });

export default function LaborPage() {
  const [data, setData] = useState([]);
  const [form, setForm] = useState(getInitialForm);
  const [editingId, setEditingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [error, setError] = useState("");

  const formMembers = useMemo(() => {
    if (form.laborType === "team") return form.members || [];

    return [
      {
        name: form.name || "",
        availableTime: form.availableTime,
        hourlyRate: form.hourlyRate,
      },
    ];
  }, [form]);

  const formTotals = useMemo(() => getMemberTotals(formMembers), [formMembers]);

  const getUser = useCallback(() => {
    const u = localStorage.getItem("user");
    return u ? JSON.parse(u) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const res = await fetch(`/api/labor?userId=${user.id}`);
    const json = await res.json();
    if (res.ok) {
      setData(
        json.map((labor) => ({
          ...labor,
          laborType: getLaborType(labor),
        }))
      );
    }
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  /* ================= ACTIONS ================= */
  const updateNumberField = (field, value, min = 0, max = Infinity) => {
    const number = value === "" ? "" : clamp(toNumber(value, min), min, max);

    setForm((prev) => ({
      ...prev,
      [field]: number,
    }));
  };

  const updateMember = (index, field, value) => {
    setForm((prev) => {
      const members = [...(prev.members || [])];
      const current = members[index] || createMember();
      const nextValue =
        field === "name"
          ? value
          : value === ""
            ? ""
          : field === "availableTime"
              ? clamp(toNumber(value, 0), 0, 24)
              : toNumber(value, 0);

      members[index] = {
        ...current,
        [field]: nextValue,
      };

      return {
        ...prev,
        members,
      };
    });
  };

  const addMember = () => {
    setForm((prev) => ({
      ...prev,
      members: [...(prev.members || []), createMember()],
    }));
  };

  const removeMember = (index) => {
    setForm((prev) => {
      const members = (prev.members || []).filter((_, rowIndex) => rowIndex !== index);

      return {
        ...prev,
        members: members.length ? members : [createMember()],
      };
    });
  };

  const changeLaborType = (laborType) => {
    setForm((prev) => ({
      ...prev,
      laborType,
      members:
        laborType === "team"
          ? prev.members?.length
            ? prev.members
            : [createMember()]
          : [createMember()],
    }));
  };

  const resetForm = () => {
    setForm(getInitialForm());
    setEditingId(null);
    setError("");
  };

  const handleSubmit = async () => {
    const user = getUser();
    if (!user) return;

    const method = editingId ? "PUT" : "POST";
    const isTeam = form.laborType === "team";
    const members = isTeam
      ? (form.members || []).map((member) => ({
          name: member.name,
          availableTime: clamp(toNumber(member.availableTime, 0), 0, 24),
          hourlyRate: toNumber(member.hourlyRate, 0),
        }))
      : [];

    if (!form.name?.trim()) {
      setError("Нэр шаардлагатай");
      return;
    }

    if (isTeam && members.every((member) => !member.name?.trim())) {
      setError("Багийн бүрэлдэхүүн шаардлагатай");
      return;
    }

    const res = await fetch("/api/labor", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        laborType: form.laborType,
        name: form.name,
        availableTime: clamp(toNumber(form.availableTime, 0), 0, 24),
        hourlyRate: toNumber(form.hourlyRate, 0),
        members,
      }),
    });

    if (!res.ok) {
      const json = await res.json();
      setError(json.message || "Ажиллах хүч хадгалахад алдаа гарлаа");
      return;
    }

    resetForm();
    fetchData();
  };

  const handleDelete = async (id) => {
    await fetch(`/api/labor?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleEdit = (item) => {
    const laborType = getLaborType(item);
    const members = normalizeMembers(item);
    const firstMember = members[0] || createMember();

    setForm({
      ...getInitialForm(),
      ...item,
      laborType,
      name: item.name || "",
      availableTime: firstMember.availableTime,
      hourlyRate: firstMember.hourlyRate,
      members,
    });
    setEditingId(item._id);
    setExpandedId(null);
    setError("");
  };

  /* ================= STATS ================= */
  const totalWorkers = data.reduce(
    (sum, labor) => sum + getLaborTotals(labor).workerCount,
    0
  );

  const avgHourlyCost =
    data.length > 0
      ? Math.round(
          data.reduce(
            (sum, labor) => sum + getLaborTotals(labor).totalHourlyCost,
            0
          ) / data.length
        )
      : 0;

  const totalTime = data.reduce(
    (sum, labor) => sum + getLaborTotals(labor).availableTime,
    0
  );

  return (
    <DashboardShell title="Ажиллах хүч">
      {/* ================= STATS ================= */}
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт ажилтан</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">
            {totalWorkers}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-blue-100">Дундаж цагийн цалин</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(avgHourlyCost)} ₮
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-emerald-100">Нийт ажиллах цаг/өдөр</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {totalTime.toLocaleString()} цаг
          </h2>
        </div>
      </div>

      {/* ================= FORM ================= */}
      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Ажиллах хүч засах" : "Шинэ ажиллах хүч"}
            </h2>
          </div>
        </div>

        <div className="p-6">
        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {form.laborType === "worker" ? (
          <>
            <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_180px_200px]">
              <div>
                <label className={labelClass}>Нэр</label>
                <input
                  placeholder="Жишээ: Будгийн ажилтан"
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Ажлын цаг</label>
                <input
                  type="number"
                  min="0"
                  max="24"
                  placeholder="0-24 цаг/өдөр"
                  value={form.availableTime ?? ""}
                  onChange={(e) =>
                    updateNumberField("availableTime", e.target.value, 0, 24)
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Цагийн цалин</label>
                <input
                  placeholder="₮/цаг"
                  type="number"
                  min="0"
                  value={form.hourlyRate || ""}
                  onChange={(e) =>
                    updateNumberField("hourlyRate", e.target.value, 0)
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="ml-4 inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.laborType === "team"}
                  onChange={(e) =>
                    changeLaborType(e.target.checked ? "team" : "worker")
                  }
                  className="h-4 w-4 accent-slate-900 cursor-pointer"
                />
                Баг эсэх
              </label>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_180px_200px]">
              <div>
                <label className={labelClass}>Багийн нэр</label>
                <input
                  placeholder="Жишээ: Угсралтын баг"
                  value={form.name || ""}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Боломжит цаг/өдөр</label>
                <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                  {formTotals.availableTime.toLocaleString()} цаг
                </div>
              </div>

              <div>
                <label className={labelClass}>Цагийн цалин</label>
                <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                  {formatMoney(formTotals.totalHourlyCost)} ₮
                </div>
              </div>
            </div>

            <div>
              <label className="ml-4 inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.laborType === "team"}
                  onChange={(e) =>
                    changeLaborType(e.target.checked ? "team" : "worker")
                  }
                  className="h-4 w-4 accent-slate-900 cursor-pointer"
                />
                Баг эсэх
              </label>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Багийн бүрэлдэхүүн
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addMember}
                  className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 transition hover:border-blue-400 hover:bg-blue-100 hover:text-blue-800 cursor-pointer"
                >
                  Ажилтан нэмэх
                </button>
              </div>
              <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col className="w-[34%]" />
                  <col className="w-[24%]" />
                  <col className="w-[24%]" />
                  <col className="w-[18%]" />
                </colgroup>
                <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                  <tr>
                    <th className="px-3 py-4 font-semibold">
                      <span className="ml-4">Нэр</span>
                    </th>
                    <th className="px-3 py-4 font-semibold">
                      <span className="ml-4">Ажлын цаг</span>
                    </th>
                    <th className="px-3 py-4 font-semibold">
                      <span className="ml-4">Цагийн цалин</span>
                    </th>
                    <th className="px-7 py-4 text-right font-semibold">Үйлдэл</th>
                  </tr>
                </thead>
                <tbody>
                  {(form.members || []).map((member, index) => (
                    <tr key={index} className="border-t border-slate-200">
                      <td className="px-4 py-3">
                        <input
                          value={member.name || ""}
                          onChange={(e) => updateMember(index, "name", e.target.value)}
                          className={compactInputClass}
                          placeholder="Ахлагч"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          max="24"
                          value={member.availableTime ?? ""}
                          onChange={(e) =>
                            updateMember(index, "availableTime", e.target.value)
                          }
                          className={compactInputClass}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          value={member.hourlyRate || ""}
                          onChange={(e) =>
                            updateMember(index, "hourlyRate", e.target.value)
                          }
                          className={compactInputClass}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => removeMember(index)}
                          className="rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Хасах
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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

      {/* ================= TABLE ================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 p-6">
          <h2 className="text-lg font-semibold text-slate-900">Жагсаалт</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] table-fixed text-sm">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[18%]" />
              <col className="w-[20%]" />
              <col className="w-[20%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Нэр</th>
                <th className="px-6 py-4 font-semibold">Төрөл</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Боломжит цаг/өдөр</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">Цагийн цалин</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>

            <tbody>
              {data.map((item) => {
                const laborType = getLaborType(item);
                const totals = getLaborTotals(item);
                const isExpanded = expandedId === item._id;

                return (
                  <Fragment key={item._id}>
                    <tr
                      onClick={() =>
                        laborType === "team" &&
                        setExpandedId((prev) => (prev === item._id ? null : item._id))
                      }
                      className={`border-t border-slate-200 transition ${
                        laborType === "team" ? "cursor-pointer" : ""
                      } ${laborType === "team" ? "bg-slate-50/50 hover:bg-slate-100" : "hover:bg-slate-50"}`}
                    >
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {item.name}
                        {laborType === "team" && (
                          <p className="text-xs text-slate-400">
                            {isExpanded ? "Багийн бүтцийг хаах" : "Багийн бүтцийг харах"}
                          </p>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            laborType === "team"
                              ? "bg-slate-800 text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {laborType === "team" ? "Баг" : "Ажилтан"}
                        </span>
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                        {totals.availableTime.toLocaleString()} цаг
                      </td>

                      <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                        {formatMoney(totals.totalHourlyCost)} ₮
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

                    {laborType === "team" && isExpanded && (
                      <tr className="border-t border-slate-200 bg-slate-50">
                        <td colSpan={5} className="px-6 py-5">
                          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                            <table className="w-full table-fixed text-sm">
                              <colgroup>
                                <col className="w-[40%]" />
                                <col className="w-[30%]" />
                                <col className="w-[30%]" />
                              </colgroup>
                              <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                                <tr>
                                  <th className="px-5 py-3 font-semibold">Нэр</th>
                                  <th className="px-5 py-3 font-semibold">Ажлын цаг</th>
                                  <th className="px-5 py-3 font-semibold">Цагийн цалин</th>
                                </tr>
                              </thead>
                              <tbody>
                                {totals.members.map((member, index) => (
                                  <tr
                                    key={`${member.name}-${index}`}
                                    className="border-t border-slate-200 first:border-t-0 hover:bg-slate-50"
                                  >
                                    <td className="px-5 py-4 font-medium text-slate-900">
                                      {member.name || "-"}
                                    </td>
                                    <td className="px-5 py-4 font-medium text-slate-700">
                                      {member.availableTime} цаг
                                    </td>
                                    <td className="px-5 py-4 font-medium text-slate-700">
                                      {formatMoney(member.hourlyRate)} ₮
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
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
