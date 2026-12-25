"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Trash2 } from "lucide-react";
const usageTypeOptions = [
  { value: "area", label: "Талбай" },
  { value: "length", label: "Урт" },
  { value: "piece", label: "Ширхэг" },
  { value: "liquid", label: "Шингэн" },
  { value: "solid", label: "Хатуу" },
];
const getDefaultUnitForUsageType = (usageType) => {
  if (usageType === "area") return "м²";
  if (usageType === "length") return "метр";
  if (usageType === "liquid") return "литр";
  if (usageType === "solid") return "м³";

  return "ш";
};

const getInitialForm = () => ({
  usageType: "piece",
  unit: getDefaultUnitForUsageType("piece"),
  sheetLengthM: 0,
  sheetWidthM: 0,
  rollLengthM: 0,
  packageQuantity: 0,
  dimensionLengthM: 0,
  dimensionWidthM: 0,
  dimensionThicknessM: 0,
  unitCost: 0,
  stock: 0,
  stockByCalendar: [],
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getCalendarId = (stockItem) =>
  stockItem?.calendarId?._id || stockItem?.calendarId || "";

const getSheetLengthM = (material = {}) =>
  Math.max(0, toNumber(material.sheetLengthM ?? material.sheetLengthMm, 0));

const getSheetWidthM = (material = {}) =>
  Math.max(0, toNumber(material.sheetWidthM ?? material.sheetWidthMm, 0));

const getRollLengthM = (material = {}) =>
  Math.max(0, toNumber(material.rollLengthM, 0));

const getPackageQuantity = (material = {}) =>
  Math.max(0, toNumber(material.packageQuantity, 0));

const getDimensionLengthM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionLengthM ?? material.dimensionLengthMm, 0));

const getDimensionWidthM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionWidthM ?? material.dimensionWidthMm, 0));

const getDimensionThicknessM = (material = {}) =>
  Math.max(0, toNumber(material.dimensionThicknessM ?? material.dimensionThicknessMm, 0));

const getResolvedUsageType = (material = {}) => {
  if (material.usageType === "volume") {
    return material.unit === "м³" ? "solid" : "liquid";
  }

  return material.usageType || "piece";
};

const getStockMultiplier = (material = {}) => {
  const usageType = getResolvedUsageType(material);

  if (usageType === "area") {
    return getSheetLengthM(material) * getSheetWidthM(material);
  }

  if (usageType === "length") {
    return getRollLengthM(material);
  }

  if (usageType === "piece") {
    return getPackageQuantity(material) || 1;
  }

  if (usageType === "liquid") {
    return getPackageQuantity(material) || 1;
  }

  if (usageType === "solid") {
    return (
      getDimensionLengthM(material) *
      getDimensionWidthM(material) *
      getDimensionThicknessM(material)
    );
  }

  return 1;
};

const getStockInputLabel = (material = {}) => {
  return "Тоо хэмжээ";
};

const getStockUnitLabel = () => "ширхэг";

const getMeasureUnit = (material = {}) => {
  const usageType = getResolvedUsageType(material);
  return getDefaultUnitForUsageType(usageType);
};

const getComputedMeasureValue = (material = {}) =>
  getStockMultiplier(material) || 0;

const getInputUnitCost = (material = {}) =>
  toNumber(material.unitCost, 0) * (getComputedMeasureValue(material) || 1);

const normalizeStockRows = (material = {}) => {
  const multiplier = getStockMultiplier(material) || 1;
  const rows = Array.isArray(material.stockByCalendar)
    ? material.stockByCalendar.map((item) => ({
        calendarId: getCalendarId(item),
        inputQuantity:
          item.inputQuantity === undefined || item.inputQuantity === null || item.inputQuantity === ""
            ? toNumber(item.stock, 0) / multiplier
            : toNumber(item.inputQuantity, 0),
        stock:
          item.inputQuantity === undefined || item.inputQuantity === null || item.inputQuantity === ""
            ? toNumber(item.stock, 0) / multiplier
            : toNumber(item.inputQuantity, 0),
      }))
    : [];

  if (rows.length > 0) return rows;

  const stock = toNumber(material.stock, 0);
  return stock > 0 ? [{ calendarId: "", inputQuantity: stock, stock }] : [];
};

const getTotalStock = (material = {}) => {
  const rows = normalizeStockRows(material).filter((row) => row.calendarId);

  if (rows.length > 0) {
    return rows.reduce((sum, row) => sum + toNumber(row.inputQuantity, 0), 0);
  }

  return toNumber(material.stock, 0);
};

const getTotalAvailableMeasure = (material = {}) =>
  getTotalStock(material) * (getStockMultiplier(material) || 1);

const formatMoney = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 2,
  });

const formatNumber = (value, maximumFractionDigits = 3) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits,
  });

const getMaterialMeasure = (material = {}) => {
  const usageType = getResolvedUsageType(material);
  const multiplier = getComputedMeasureValue(material);

  if (usageType === "area") {
    if (!multiplier) return "-";

    return `${formatNumber(multiplier)} м²`;
  }

  if (usageType === "length") {
    const length = getRollLengthM(material);

    if (!length) return "-";

    return `${formatNumber(length)} метр`;
  }

  if (usageType === "liquid") {
    const quantity = getPackageQuantity(material);

    if (!quantity) return "-";

    return `${formatNumber(quantity)} литр`;
  }

  if (usageType === "piece") {
    const quantity = getPackageQuantity(material) || 1;

    return `${formatNumber(quantity)} ш`;
  }

  if (usageType === "solid") {
    if (!multiplier) return "-";

    return `${formatNumber(multiplier)} м³`;
  }

  return "1 ш";
};

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";

const compactInputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";

const labelClass = "ml-2 text-xs text-gray-500";

export default function MaterialPage() {
  const [data, setData] = useState([]);
  const [calendars, setCalendars] = useState([]);
  const [form, setForm] = useState(getInitialForm);
  const [editingId, setEditingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const calendarById = useMemo(
    () =>
      calendars.reduce((map, calendar) => {
        map[calendar._id] = calendar;
        return map;
      }, {}),
    [calendars]
  );

  const calendarNameById = useMemo(
    () =>
      calendars.reduce((map, calendar) => {
        map[calendar._id] = calendar.name;
        return map;
      }, {}),
    [calendars]
  );

  const getUser = useCallback(() => {
    const u = localStorage.getItem("user");
    return u ? JSON.parse(u) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const res = await fetch(`/api/material?userId=${user.id}`);
    const json = await res.json();
    if (res.ok) setData(Array.isArray(json) ? json : []);
  }, [getUser]);

  const fetchCalendars = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const res = await fetch(`/api/calendar?userId=${user.id}`);
    const json = await res.json();
    if (res.ok) setCalendars(Array.isArray(json) ? json : []);
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCalendars();
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchCalendars, fetchData]);

  const resetForm = () => {
    setForm(getInitialForm());
    setEditingId(null);
    setExpandedId(null);
  };

  const addStockRow = () => {
    setForm((prev) => ({
      ...prev,
      stockByCalendar: [
        ...normalizeStockRows(prev),
        { calendarId: "", inputQuantity: 0, stock: 0 },
      ],
    }));
  };

  const updateStockRow = (index, field, value) => {
    setForm((prev) => {
      const rows = normalizeStockRows(prev);
      const multiplier = getStockMultiplier(prev) || 1;
      const nextRow = {
        ...rows[index],
        [field]:
          field === "inputQuantity" || field === "stock"
            ? Math.max(0, toNumber(value, 0))
            : value,
      };

      if (field === "inputQuantity") {
        nextRow.stock = nextRow.inputQuantity;
      }

      if (field === "stock") {
        nextRow.inputQuantity = nextRow.stock;
      }

      rows[index] = {
        ...nextRow,
      };

      return {
        ...prev,
        stockByCalendar: rows,
        stock: rows.reduce((sum, row) => sum + toNumber(row.inputQuantity, 0), 0),
      };
    });
  };

  const removeStockRow = (index) => {
    setForm((prev) => {
      const rows = normalizeStockRows(prev).filter(
        (_, rowIndex) => rowIndex !== index
      );

      return {
        ...prev,
        stockByCalendar: rows,
        stock: rows.reduce((sum, row) => sum + toNumber(row.inputQuantity, 0), 0),
      };
    });
  };

  const handleSubmit = async () => {
    const user = getUser();
    if (!user) return;

    const method = editingId ? "PUT" : "POST";
    const usageType = getResolvedUsageType(form);
    const stockByCalendar = normalizeStockRows(form);
    const stock = stockByCalendar.reduce(
      (sum, row) => sum + toNumber(row.inputQuantity, 0),
      0
    );

    await fetch("/api/material", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        type: "material",
        ...form,
        usageType,
        unit: getDefaultUnitForUsageType(usageType),
        stock,
        stockByCalendar,
      }),
    });

    resetForm();
    fetchData();
  };

  const handleDelete = async (id) => {
    await fetch(`/api/material?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleEdit = (item) => {
    const stockByCalendar = normalizeStockRows(item);

    setForm({
      ...getInitialForm(),
      ...item,
      usageType: getResolvedUsageType(item),
      unit: getDefaultUnitForUsageType(getResolvedUsageType(item)),
      sheetLengthM: getSheetLengthM(item),
      sheetWidthM: getSheetWidthM(item),
      rollLengthM: getRollLengthM(item),
      packageQuantity: getPackageQuantity(item),
      dimensionLengthM: getDimensionLengthM(item),
      dimensionWidthM: getDimensionWidthM(item),
      dimensionThicknessM: getDimensionThicknessM(item),
      stock: getTotalStock(item),
      stockByCalendar,
    });
    setEditingId(item._id);
    setExpandedId(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const total = data.length;
  const totalStock = data.reduce(
    (sum, material) => sum + getTotalStock(material),
    0
  );
  const totalValue = data.reduce(
    (sum, material) =>
      sum + getTotalAvailableMeasure(material) * toNumber(material.unitCost, 0),
    0
  );
  const stockRows = normalizeStockRows(form);

  return (
    <DashboardShell title="Түүхий эд">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт төрөл</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">
            {total}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-blue-100">Нийт нөөц</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {totalStock.toLocaleString("mn-MN")} ш
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <p className="text-sm font-medium text-emerald-100">Нийт үнэ</p>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(totalValue)} ₮
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Түүхий эд засах" : "Шинэ түүхий эд"}
            </h2>
          </div>
        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_170px_150px_180px]">
            <div>
              <label className={labelClass}>Нэр</label>
              <input
                placeholder="Жишээ: мод"
                value={form.name || ""}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Төрөл</label>
              <select
                value={form.usageType || "piece"}
                onChange={(event) => {
                  const usageType = event.target.value;

                  setForm({
                    ...form,
                    usageType,
                    unit: getDefaultUnitForUsageType(usageType),
                  });
                }}
                className={`${inputClass} cursor-pointer`}
              >
                {usageTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Нэгж</label>
              <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm text-slate-700">
                {getDefaultUnitForUsageType(form.usageType || "piece")}
              </div>
            </div>

            <div>
              <label className={labelClass}>Нэгж үнэ</label>
              <input
                placeholder="₮"
                type="number"
                min="0"
                value={form.unitCost || ""}
                onChange={(event) =>
                  setForm({
                    ...form,
                    unitCost: Math.max(0, toNumber(event.target.value, 0)),
                  })
                }
                className={inputClass}
              />
            </div>
          </div>

          {form.usageType !== "volume" && (
            <div className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">
              {form.usageType === "area" && (
                <>
                  <div>
                    <label className={labelClass}>Хавтан урт м</label>
                    <input
                      type="number"
                      min="0"
                      value={form.sheetLengthM || ""}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          sheetLengthM: Math.max(0, toNumber(event.target.value, 0)),
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Хавтан өргөн м</label>
                    <input
                      type="number"
                      min="0"
                      value={form.sheetWidthM || ""}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          sheetWidthM: Math.max(0, toNumber(event.target.value, 0)),
                        })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Талбай м²</label>
                    <div className="flex h-12 w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm text-slate-700">
                      {formatNumber(getComputedMeasureValue(form))}
                    </div>
                  </div>
                </>
              )}

              {form.usageType === "length" && (
                <div>
                  <label className={labelClass}> Хуйлаас урт метр</label>
                  <input
                    type="number"
                    min="0"
                    value={form.rollLengthM || ""}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        rollLengthM: Math.max(0, toNumber(event.target.value, 0)),
                      })
                    }
                    className={inputClass}
                  />
                </div>
              )}

              {form.usageType === "piece" && (
                <div>
                  <label className={labelClass}>Хайрцаг дахь ширхэг</label>
                  <input
                    type="number"
                    min="0"
                    value={form.packageQuantity || ""}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        packageQuantity: Math.max(0, toNumber(event.target.value, 0)),
                      })
                    }
                    className={inputClass}
                  />
                </div>
              )}

              {form.usageType === "liquid" && (
                <div>
                  <label className={labelClass}>
                    Савны хэмжээ ({getDefaultUnitForUsageType(form.usageType || "liquid")})
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.packageQuantity || ""}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        packageQuantity: Math.max(0, toNumber(event.target.value, 0)),
                      })
                    }
                    className={inputClass}
                  />
                </div>
              )}

              {form.usageType === "solid" && (
                <>
                  <div>
                    <label className={labelClass}>Урт м</label>
                    <input
                      type="number"
                      min="0"
                      value={form.dimensionLengthM || ""}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dimensionLengthM: Math.max(0, toNumber(event.target.value, 0)),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Өргөн м</label>
                    <input
                      type="number"
                      min="0"
                      value={form.dimensionWidthM || ""}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dimensionWidthM: Math.max(0, toNumber(event.target.value, 0)),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Зузаан м</label>
                    <input
                      type="number"
                      min="0"
                      value={form.dimensionThicknessM || ""}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dimensionThicknessM: Math.max(0, toNumber(event.target.value, 0)),
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </>
              )}

            </div>
          )}

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-800">Нөөц</h3>

              <button
                type="button"
                onClick={addStockRow}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-100 cursor-pointer"
              >
                Нөөц нэмэх
              </button>
            </div>

            <div className="p-4">
              {stockRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Календарийн нөөц нэмээгүй байна.
                </div>
              ) : (
                <table className="w-full table-fixed text-sm">
                  <colgroup>
                    <col className="w-[42%]" />
                    <col className="w-[22%]" />
                    <col className="w-[20%]" />
                    <col className="w-[16%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                    <tr>
                      <th className="px-3 py-4 font-semibold">
                        <span className="ml-4">Календар</span>
                      </th>
                      <th className="px-3 py-4 font-semibold">
                        <span className="ml-4">{getStockInputLabel(form)}</span>
                      </th>
                      <th className="px-3 py-4 font-semibold">
                        <span className="ml-4">
                          Боломжит ({getMeasureUnit(form)})
                        </span>
                      </th>
                      <th className="px-7 py-4 text-right font-semibold">
                        Үйлдэл
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockRows.map((row, index) => (
                      <tr
                        key={`${row.calendarId}-${index}`}
                        className="border-t border-slate-200"
                      >
                        <td className="px-4 py-3">
                          <select
                            value={row.calendarId || ""}
                            onChange={(event) =>
                              updateStockRow(
                                index,
                                "calendarId",
                                event.target.value
                              )
                            }
                            className={`${compactInputClass} cursor-pointer`}
                          >
                            <option value="">Календар сонгох</option>
                            {calendars.map((calendar) => (
                              <option key={calendar._id} value={calendar._id}>
                                {calendar.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            placeholder="Нөөц"
                            type="number"
                            min="0"
                            value={row.inputQuantity || ""}
                            onChange={(event) =>
                              updateStockRow(index, "inputQuantity", event.target.value)
                            }
                            className={compactInputClass}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600">
                            {(toNumber(row.inputQuantity, 0) * (getStockMultiplier(form) || 1)).toLocaleString("mn-MN", {
                              maximumFractionDigits: 2,
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => removeStockRow(index)}
                            className="rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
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
          <table className="w-full min-w-[940px] table-fixed text-sm">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[24%]" />
              <col className="w-[14%]" />
              <col className="w-[16%]" />
              <col className="w-[14%]" />
              <col className="w-[10%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Нэр</th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">
                  Нэгж хэмжээ
                </th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">
                  Нэгж үнэ
                </th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">
                  Нийт нөөц
                </th>
                <th className="px-6 py-4 font-semibold whitespace-nowrap">
                  Нийт үнэ
                </th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>

            <tbody>
              {data.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={6}>
                    Түүхий эд бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                data.map((item) => {
                  const itemStockRows = normalizeStockRows(item).filter(
                    (row) => row.calendarId
                  );
                  const totalItemStock = getTotalStock(item);
                  const totalAvailableMeasure = getTotalAvailableMeasure(item);
                  const totalInputQuantity = itemStockRows.reduce(
                    (sum, row) => sum + toNumber(row.inputQuantity, 0),
                    0
                  );
                  const totalItemValue = totalAvailableMeasure * toNumber(item.unitCost, 0);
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
                          {item.name || "-"}
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-700">
                          {getMaterialMeasure(item)}
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-700 whitespace-nowrap">
                          {formatMoney(getInputUnitCost(item))} ₮/{getStockUnitLabel(item)}
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {totalInputQuantity.toLocaleString("mn-MN", {
                            maximumFractionDigits: 2,
                          })} {getStockUnitLabel(item)}
                          <p className="text-xs font-normal text-slate-400">
                            {totalAvailableMeasure.toLocaleString("mn-MN", {
                              maximumFractionDigits: 2,
                            })} {getMeasureUnit(item)} · {itemStockRows.length} календар
                          </p>
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {formatMoney(totalItemValue)} ₮
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-3">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleEdit(item);
                              }}
                              className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-blue-500" />
                            </button>

                            <button
                              type="button"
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
                          <td colSpan={6} className="px-6 py-3">
                            {itemStockRows.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-500">
                                Календарийн нөөц бүртгээгүй байна.
                              </div>
                            ) : (
                              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                <table className="w-full table-fixed text-sm">
                                  <tbody>
                                    {itemStockRows.map((row, index) => {
                                      const calendarId = getCalendarId(row);
                                      const calendar = calendarById[calendarId];
                                      const stock = toNumber(row.inputQuantity, 0);
                                      const availableMeasure =
                                        stock * (getStockMultiplier(item) || 1);
                                      const percent =
                                        totalItemStock > 0
                                          ? (stock / totalItemStock) * 100
                                          : 0;
                                      const stockValue =
                                        availableMeasure * toNumber(item.unitCost, 0);

                                      return (
                                        <tr
                                          key={`${calendarId}-${index}`}
                                          className="border-t border-slate-100 first:border-t-0 hover:bg-slate-50"
                                        >
                                          <td className="w-[34%] px-5 py-3 font-medium text-slate-900">
                                            {calendar?.name ||
                                              calendarNameById[calendarId] ||
                                              "Календар олдсонгүй"}
                                          </td>
                                          <td className="w-[20%] px-5 py-3 text-slate-600 whitespace-nowrap">
                                            {toNumber(row.inputQuantity, 0).toLocaleString("mn-MN", {
                                              maximumFractionDigits: 2,
                                            })} {getStockUnitLabel(item)}
                                            <p className="text-xs text-slate-400">
                                              {availableMeasure.toLocaleString("mn-MN", {
                                                maximumFractionDigits: 2,
                                              })} {getMeasureUnit(item)}
                                            </p>
                                          </td>
                                          <td className="w-[26%] px-5 py-3">
                                            <div className="flex items-center gap-3">
                                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                                                <div
                                                  className="h-full rounded-full bg-slate-500"
                                                  style={{
                                                    width: `${Math.min(
                                                      100,
                                                      percent
                                                    )}%`,
                                                  }}
                                                />
                                              </div>
                                              <span className="w-10 text-right text-xs text-slate-500">
                                                {Math.round(percent)}%
                                              </span>
                                            </div>
                                          </td>
                                          <td className="w-[20%] px-5 py-3 text-right text-slate-700 whitespace-nowrap">
                                            {formatMoney(stockValue)} ₮
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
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
