"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Plus, Trash2 } from "lucide-react";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const compactInputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";

const getEmptyCalendarDemand = () => ({
  id: null,
  calendarId: "",
  quantity: "",
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const formatQuantity = (value, maximumFractionDigits = 0) => {
  const number = toNumber(value, 0);
  const hasFraction = !Number.isInteger(number);

  return new Intl.NumberFormat("mn-MN", {
    maximumFractionDigits,
    minimumFractionDigits: maximumFractionDigits > 0 && hasFraction ? 1 : 0,
  }).format(number);
};

const formatWholeQuantity = (value) => formatQuantity(Math.round(toNumber(value, 0)));

const getCalendarDateLabel = (calendar) => {
  if (!calendar?.startDate || !calendar?.endDate) return "-";
  return `${calendar.startDate} - ${calendar.endDate}`;
};

const normalizeCalendarRows = (rows) =>
  rows.map((row) => ({
    calendarId: row.calendarId || "",
    quantity: toNumber(row.quantity, 0),
  }));

export default function DemandPage() {
  const [productId, setProductId] = useState("");
  const [calendarRows, setCalendarRows] = useState([getEmptyCalendarDemand()]);
  const [error, setError] = useState("");
  const [calendars, setCalendars] = useState([]);
  const [products, setProducts] = useState([]);
  const [demandGroups, setDemandGroups] = useState([]);
  const [editingDemandId, setEditingDemandId] = useState(null);
  const [editingProductId, setEditingProductId] = useState(null);
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const getUser = useCallback(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const [calendarRes, productRes, demandRes] = await Promise.all([
        fetch(`/api/calendar?userId=${user.id}`),
        fetch(`/api/product?userId=${user.id}`),
        fetch(`/api/demand?userId=${user.id}`),
      ]);

      const [calendarJson, productJson, demandJson] = await Promise.all([
        calendarRes.json(),
        productRes.json(),
        demandRes.json(),
      ]);

      setCalendars(Array.isArray(calendarJson) ? calendarJson : []);
      setProducts(Array.isArray(productJson) ? productJson : []);
      setDemandGroups(Array.isArray(demandJson) ? demandJson : []);
      setError("");
    } catch (fetchError) {
      console.error("DEMAND PAGE FETCH ERROR:", fetchError);
      setError("Эрэлтийн мэдээлэл авахад алдаа гарлаа");
    } finally {
      setLoading(false);
    }
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const groupedDemands = useMemo(
    () =>
      demandGroups
        .map((group) => {
          const rows = [...(group.demandByCalendar || [])].sort((left, right) =>
            (left?.calendarId?.startDate || "").localeCompare(
              right?.calendarId?.startDate || ""
            )
          );
          const totalQuantity = rows.reduce(
            (sum, row) => sum + toNumber(row.quantity, 0),
            0
          );

          return {
            ...group,
            rows,
            totalQuantity,
            averageQuantity: rows.length > 0 ? totalQuantity / rows.length : 0,
            calendarCount: rows.length,
          };
        })
        .sort((left, right) =>
          (left?.productId?.name || "").localeCompare(
            right?.productId?.name || "",
            "mn"
          )
        ),
    [demandGroups]
  );

  const totalDemand = groupedDemands.reduce(
    (sum, group) => sum + group.totalQuantity,
    0
  );
  const averageSortedGroups = [...groupedDemands].sort(
    (left, right) => right.averageQuantity - left.averageQuantity
  );
  const highestAverageGroup = averageSortedGroups[0];
  const lowestAverageGroup = averageSortedGroups[averageSortedGroups.length - 1];

  const requestJson = async (url, options = {}, fallbackMessage) => {
    const response = await fetch(url, options);
    const json = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(json.message || fallbackMessage);
    }

    return json;
  };

  const resetForm = () => {
    setProductId("");
    setCalendarRows([getEmptyCalendarDemand()]);
    setEditingDemandId(null);
    setEditingProductId(null);
    setExpandedProductId(null);
    setError("");
  };

  const addCalendarRow = () => {
    setCalendarRows((prev) => [...prev, getEmptyCalendarDemand()]);
  };

  const updateCalendarRow = (index, field, value) => {
    setCalendarRows((prev) =>
      prev.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              [field]:
                field === "quantity" ? value.replace(/[^\d]/g, "") : value,
            }
          : row
      )
    );
  };

  const removeCalendarRow = (index) => {
    setCalendarRows((prev) => {
      if (prev.length === 1) return [getEmptyCalendarDemand()];
      return prev.filter((_, rowIndex) => rowIndex !== index);
    });
  };

  const validateForm = () => {
    if (!productId) return "Бүтээгдэхүүн сонгоно";
    if (calendarRows.length === 0) return "Календар нэмнэ";

    const existingProductGroup = groupedDemands.find(
      (group) => getId(group.productId) === productId
    );

    if (
      existingProductGroup &&
      getId(existingProductGroup._id) !== getId(editingDemandId)
    ) {
      return "Энэ бүтээгдэхүүний эрэлт бүртгэлтэй байна. Жагсаалтаас засварлана уу.";
    }

    const selectedCalendarIds = new Set();

    for (const [index, row] of calendarRows.entries()) {
      if (!row.calendarId) return `${index + 1}-р календар сонгоно`;

      if (selectedCalendarIds.has(row.calendarId)) {
        return "Нэг календарийг давхар оруулахгүй";
      }

      selectedCalendarIds.add(row.calendarId);

      if (toNumber(row.quantity, 0) <= 0) {
        return `${index + 1}-р календарийн эрэлт 0-ээс их байна`;
      }
    }

    return "";
  };

  const openProductDemands = (group) => {
    if (!group) return;

    setProductId(getId(group.productId));
    setCalendarRows(
      (group.rows || []).map((row) => ({
        id: getId(row._id),
        calendarId: getId(row.calendarId),
        quantity: `${toNumber(row.quantity, 0)}`,
      }))
    );
    setEditingDemandId(getId(group._id));
    setEditingProductId(getId(group.productId));
    setExpandedProductId(getId(group.productId));
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSave = async () => {
    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    const user = getUser();
    if (!user || saving) return;

    const normalizedRows = normalizeCalendarRows(calendarRows);
    setSaving(true);
    setError("");

    try {
      await requestJson(
        "/api/demand",
        {
          method: editingDemandId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(editingDemandId ? { id: editingDemandId } : {}),
            userId: user.id,
            productId,
            demandByCalendar: normalizedRows,
          }),
        },
        "Эрэлт хадгалахад алдаа гарлаа"
      );

      resetForm();
      fetchData();
    } catch (saveError) {
      console.error("DEMAND PAGE SAVE ERROR:", saveError);
      setError(saveError.message || "Хадгалах үед алдаа гарлаа");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async (demandId) => {
    try {
      await requestJson(
        `/api/demand?id=${demandId}`,
        { method: "DELETE" },
        "Эрэлт устгахад алдаа гарлаа"
      );

      if (getId(editingDemandId) === demandId) {
        resetForm();
      }

      fetchData();
    } catch (deleteError) {
      console.error("DEMAND PAGE GROUP DELETE ERROR:", deleteError);
      setError(deleteError.message || "Эрэлт устгахад алдаа гарлаа");
    }
  };

  return (
    <DashboardShell title="Эрэлт">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-slate-300">Нийт бүтээгдэхүүн</p>
            <p className="mt-1 text-xs text-slate-400">
              Эрэлттэй бүтээгдэхүүний тоо
            </p>
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-white">
            {groupedDemands.length}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-blue-100">Хамгийн өндөр дундаж</p>
            <p className="mt-1 truncate text-xs text-blue-200">
              {highestAverageGroup?.productId?.name || "-"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatWholeQuantity(highestAverageGroup?.averageQuantity || 0)}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-emerald-100">Нийт эрэлт</p>
            <p className="mt-1 truncate text-xs text-emerald-200">
              {lowestAverageGroup?.productId?.name
                ? `Хамгийн бага дундаж: ${lowestAverageGroup.productId.name}`
                : "Бүртгэл байхгүй"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatQuantity(totalDemand)}
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingDemandId ? "Бүтээгдэхүүний эрэлт засах" : "Бүтээгдэхүүний эрэлт нэмэх"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Нэг бүтээгдэхүүн дээр олон календарийн эрэлт нэг дор бүртгэнэ.
            </p>
          </div>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <label className={labelClass}>Бүтээгдэхүүн</label>
              <select
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                disabled={Boolean(editingProductId)}
                className={`${inputClass} cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`}
              >
                <option value="">Бүтээгдэхүүн сонгох</option>
                {products.map((product) => (
                  <option key={product._id} value={product._id}>
                    {product.name}
                  </option>
                ))}
              </select>
              {editingProductId && (
                <p className="mt-2 text-xs text-slate-500">
                  Засварлах үед бүтээгдэхүүн солихгүй. Өөр бүтээгдэхүүнд эрэлт нэмэх бол
                  одоогийн засварыг болино.
                </p>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-800">Эрэлт</h3>

              <button
                type="button"
                onClick={addCalendarRow}
                disabled={!calendars.length}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Эрэлт нэмэх
              </button>
            </div>

            <div className="p-4">
              {!calendars.length ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Эхлээд календар үүсгээд дараа нь эрэлт нэмнэ.
                </div>
              ) : calendarRows.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Одоогоор эрэлт нэмээгүй байна.
                </div>
              ) : (
                <table className="w-full table-fixed text-sm">
                  <colgroup>
                    <col className="w-[52%]" />
                    <col className="w-[28%]" />
                    <col className="w-[20%]" />
                  </colgroup>
                  <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                    <tr>
                      <th className="px-3 py-4 font-semibold">
                        <span className="ml-4">Календар</span>
                      </th>
                      <th className="px-3 py-4 font-semibold">
                        <span className="ml-4">Эрэлт</span>
                      </th>
                      <th className="px-7 py-4 text-right font-semibold">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calendarRows.map((row, index) => {
                      const selectedOtherCalendars = new Set(
                        calendarRows
                          .filter((_, rowIndex) => rowIndex !== index)
                          .map((item) => item.calendarId)
                          .filter(Boolean)
                      );

                      return (
                        <tr
                          key={row.id || `new-${index}`}
                          className="border-t border-slate-200"
                        >
                          <td className="px-4 py-3">
                            <select
                              value={row.calendarId}
                              onChange={(event) =>
                                updateCalendarRow(
                                  index,
                                  "calendarId",
                                  event.target.value
                                )
                              }
                              className={`${compactInputClass} cursor-pointer`}
                            >
                              <option value="">Календар сонгох</option>
                              {calendars.map((calendar) => (
                                <option
                                  key={calendar._id}
                                  value={calendar._id}
                                  disabled={
                                    selectedOtherCalendars.has(calendar._id) &&
                                    calendar._id !== row.calendarId
                                  }
                                >
                                  {calendar.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min="0"
                              value={row.quantity}
                              onChange={(event) =>
                                updateCalendarRow(
                                  index,
                                  "quantity",
                                  event.target.value
                                )
                              }
                              className={compactInputClass}
                              placeholder="ширхэг"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeCalendarRow(index)}
                              className="rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              Хасах
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div className="mt-5 flex justify-end gap-3">
            {editingDemandId && (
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
              onClick={handleSave}
              disabled={saving}
              className="flex h-11 min-w-32 items-center justify-center rounded-xl border bg-slate-800 px-6 text-sm font-medium text-white transition hover:border-slate-900 hover:bg-slate-900 disabled:opacity-60 cursor-pointer"
            >
              {saving ? "Хадгалж байна..." : editingDemandId ? "Шинэчлэх" : "Хадгалах"}
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 p-6">
          <h2 className="text-lg font-semibold text-slate-900">Жагсаалт</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] table-fixed text-sm">
            <colgroup>
              <col className="w-[42%]" />
              <col className="w-[20%]" />
              <col className="w-[22%]" />
              <col className="w-[16%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-6 py-4 font-semibold">Бүтээгдэхүүн</th>
                <th className="px-6 py-4 font-semibold">Календар</th>
                <th className="px-6 py-4 font-semibold">Дундаж эрэлт</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={4}>
                    Уншиж байна...
                  </td>
                </tr>
              ) : groupedDemands.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={4}>
                    Эрэлт бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                groupedDemands.map((group) => {
                  const productKey = getId(group.productId);
                  const isExpanded = expandedProductId === productKey;
                  const demandId = getId(group._id);

                  return (
                    <Fragment key={demandId || productKey}>
                      <tr
                        onClick={() =>
                          setExpandedProductId((prev) =>
                            prev === productKey ? null : productKey
                          )
                        }
                        className="border-t border-slate-200 transition hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-6 py-4">
                          <div>
                            <p className="font-medium text-slate-900">
                              {group.productId?.name || "-"}
                            </p>
                          </div>
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-700">
                          {group.calendarCount} календар
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-900">
                          {formatWholeQuantity(group.averageQuantity)}
                        </td>

                        <td className="px-6 py-4 align-middle">
                          <div className="flex justify-end gap-3">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openProductDemands(group);
                              }}
                              className="rounded-lg border border-blue-100 p-2 transition hover:bg-blue-50 cursor-pointer"
                              aria-label="Эрэлт засах"
                            >
                              <Pencil className="h-4 w-4 text-blue-500" />
                            </button>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDeleteGroup(demandId);
                              }}
                              className="rounded-lg border border-red-100 p-2 transition hover:bg-red-50 cursor-pointer"
                              aria-label="Эрэлт устгах"
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="border-t border-slate-100 bg-slate-50">
                          <td className="px-6 py-3" colSpan={4}>
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                              <table className="w-full table-fixed text-sm">
                                <colgroup>
                                  <col className="w-[36%]" />
                                  <col className="w-[40%]" />
                                  <col className="w-[24%]" />
                                </colgroup>
                                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                                  <tr>
                                    <th className="px-4 py-2.5 font-semibold">Календар</th>
                                    <th className="px-4 py-2.5 font-semibold">Огноо</th>
                                    <th className="px-4 py-2.5 font-semibold">Эрэлт</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {group.rows.map((row) => (
                                    <tr
                                      key={getId(row._id) || getId(row.calendarId)}
                                      className="border-t border-slate-100 even:bg-slate-50/50"
                                    >
                                      <td className="px-4 py-2.5 font-medium text-slate-900">
                                        {row.calendarId?.name || "-"}
                                      </td>
                                      <td className="px-4 py-2.5 text-slate-600">
                                        {getCalendarDateLabel(row.calendarId)}
                                      </td>
                                      <td className="px-4 py-2.5 font-medium text-slate-900">
                                        {formatQuantity(row.quantity)}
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
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardShell>
  );
}
