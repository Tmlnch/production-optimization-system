"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { Pencil, Trash2 } from "lucide-react";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const formatMoney = (value) =>
  Math.round(toNumber(value, 0)).toLocaleString("mn-MN");

export default function DemandPage() {
  const [calendarId, setCalendarId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState("");
  const [calendars, setCalendars] = useState([]);
  const [products, setProducts] = useState([]);
  const [demands, setDemands] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const productMap = useMemo(
    () =>
      products.reduce((map, product) => {
        map[product._id] = product;
        return map;
      }, {}),
    [products]
  );

  const selectedCalendar = calendars.find((calendar) => calendar._id === calendarId);
  const getUser = useCallback(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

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

    const nextCalendars = Array.isArray(calendarJson) ? calendarJson : [];
    setCalendars(nextCalendars);
    setProducts(Array.isArray(productJson) ? productJson : []);
    setDemands(Array.isArray(demandJson) ? demandJson : []);
    setCalendarId((prev) => prev || nextCalendars[0]?._id || "");
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const validateForm = () => {
    if (!calendarId) return "Календар сонгоно";
    if (!productId) return "Бүтээгдэхүүн сонгоно";
    if (toNumber(quantity, 0) <= 0) return "Эрэлт 0-ээс их байна";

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

    const res = await fetch("/api/demand", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        calendarId,
        productId,
        quantity,
      }),
    });
    const json = await res.json();

    if (!res.ok) {
      setError(json.message || "Хадгалах үед алдаа гарлаа");
      return;
    }

    handleCancel(false);
    fetchData();
  };

  const handleEdit = (demand) => {
    setCalendarId(getId(demand.calendarId));
    setProductId(getId(demand.productId));
    setQuantity(demand.quantity);
    setEditingId(demand._id);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    await fetch(`/api/demand?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleCancel = (clearCalendar = false) => {
    if (clearCalendar) setCalendarId("");
    setProductId("");
    setQuantity("");
    setEditingId(null);
    setError("");
  };

  const filteredDemands = calendarId
    ? demands.filter((demand) => getId(demand.calendarId) === calendarId)
    : demands;
  const totalDemand = filteredDemands.reduce(
    (sum, demand) => sum + toNumber(demand.quantity, 0),
    0
  );
  const sorted = [...filteredDemands].sort(
    (a, b) => toNumber(b.quantity, 0) - toNumber(a.quantity, 0)
  );
  const maxDemand = sorted[0];
  const minDemand = sorted[sorted.length - 1];

  return (
    <DashboardShell title="Эрэлт">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-slate-300">Нийт эрэлт</p>
            <p className="mt-1 text-xs text-slate-400">
              {selectedCalendar?.name || "Бүх календар"}
            </p>
          </div>
          <h2 className="text-3xl font-semibold tracking-tight text-white">
            {totalDemand.toLocaleString("mn-MN")}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-blue-100">Хамгийн их эрэлт</p>
            <p className="mt-1 text-xs text-blue-200 truncate">
              {maxDemand?.productId?.name || "-"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {toNumber(maxDemand?.quantity, 0).toLocaleString("mn-MN")}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-emerald-100">Хамгийн бага эрэлт</p>
            <p className="mt-1 text-xs text-emerald-200 truncate">
              {minDemand?.productId?.name || "-"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {toNumber(minDemand?.quantity, 0).toLocaleString("mn-MN")}
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Эрэлт засах" : "Шинэ эрэлт"}
            </h2>
          </div>
        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">
            <div>
              <label className={labelClass}>Календар</label>
              <select
                value={calendarId}
                onChange={(event) => setCalendarId(event.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Календар сонгох</option>
                {calendars.map((calendar) => (
                  <option key={calendar._id} value={calendar._id}>
                    {calendar.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Бүтээгдэхүүн</label>
              <select
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Бүтээгдэхүүн сонгох</option>
                {products.map((product) => (
                  <option key={product._id} value={product._id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Эрэлт</label>
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className={inputClass}
                placeholder="ширхэг"
              />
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
                onClick={() => handleCancel(false)}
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] table-fixed text-sm">
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[28%]" />
              <col className="w-[24%]" />
              <col className="w-[12%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Календар</th>
                <th className="px-6 py-4 font-semibold">Огноо</th>
                <th className="px-6 py-4 font-semibold">Бүтээгдэхүүн</th>
                <th className="px-6 py-4 font-semibold">Эрэлт</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {filteredDemands.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={5}>
                    Эрэлт бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                filteredDemands.map((demand) => {
                  const product = demand.productId?.name
                    ? demand.productId
                    : productMap[getId(demand.productId)];
                  const calendar = demand.calendarId;

                  return (
                    <tr
                      key={demand._id}
                      className="border-t border-slate-200 transition hover:bg-slate-50"
                    >
                      <td className="px-6 py-4 text-slate-700">
                        {calendar?.name || "-"}
                      </td>
                      <td className="px-6 py-4 text-slate-600 whitespace-nowrap">
                        {calendar?.startDate && calendar?.endDate
                          ? `${calendar.startDate} - ${calendar.endDate}`
                          : "-"}
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {product?.name || "-"}
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {toNumber(demand.quantity, 0).toLocaleString("mn-MN")}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={() => handleEdit(demand)}
                            className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4 text-blue-500" />
                          </button>
                          <button
                            onClick={() => handleDelete(demand._id)}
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
