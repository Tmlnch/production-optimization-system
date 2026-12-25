"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/dashboardShell";
import { buildPreparationPlans } from "@/lib/cuttingStock";
import { Pencil, Plus, Trash2 } from "lucide-react";

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const compactInputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-100";
const labelClass = "ml-2 text-xs text-gray-500";
const visualColors = [
  { bg: "#dbeafe", border: "#60a5fa", text: "#1e3a8a" },
  { bg: "#ccfbf1", border: "#2dd4bf", text: "#134e4a" },
  { bg: "#dcfce7", border: "#4ade80", text: "#14532d" },
  { bg: "#fef3c7", border: "#f59e0b", text: "#78350f" },
  { bg: "#fae8ff", border: "#d946ef", text: "#701a75" },
  { bg: "#ffe4e6", border: "#fb7185", text: "#881337" },
];

const getEmptyMaterial = () => ({
  materialId: "",
  processId: "",
  itemName: "",
  lengthM: "",
  widthM: "",
  thicknessM: "",
  pieceCount: 1,
  quantity: "",
  wastePercent: 0,
});

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const formatMoney = (value) =>
  Math.round(toNumber(value, 0)).toLocaleString("mn-MN");

const formatNumber = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", {
    maximumFractionDigits: 3,
  });

const formatInputNumber = (value) => {
  if (value === undefined || value === null || value === "") return "";

  const number = Number(value);

  return Number.isFinite(number) ? String(number) : "";
};

const clampPercent = (value) => Math.min(100, Math.max(0, toNumber(value, 0)));

const toPercent = (value, total) => {
  const denominator = Math.max(toNumber(total, 0), 0);

  if (denominator <= 0) return "0%";

  return `${Math.max(0, Math.min(100, (toNumber(value, 0) / denominator) * 100))}%`;
};

const getVisualColor = (index) => visualColors[index % visualColors.length];

const getMaterialUsageType = (material = {}) => {
  if (material.usageType === "volume") {
    return material.unit === "м³" ? "solid" : "liquid";
  }

  return material.usageType || "piece";
};

const getCalculatedMaterialQuantity = (row = {}, material = {}) => {
  const usageType = getMaterialUsageType(material);
  const length = Math.max(0, toNumber(row.lengthM, 0));
  const width = Math.max(0, toNumber(row.widthM, 0));
  const thickness = Math.max(0, toNumber(row.thicknessM, 0));
  const pieceCount = Math.max(0, toNumber(row.pieceCount, 0));
  const fallbackQuantity = Math.max(0, toNumber(row.quantity, 0));

  if (usageType === "area") {
    const quantity = length * width * pieceCount;
    return quantity > 0 ? quantity : fallbackQuantity;
  }

  if (usageType === "length") {
    const quantity = length * pieceCount;
    return quantity > 0 ? quantity : fallbackQuantity;
  }

  if (usageType === "solid") {
    const quantity = length * width * thickness * pieceCount;
    return quantity > 0 ? quantity : fallbackQuantity;
  }

  if (usageType === "liquid") return fallbackQuantity;
  if (usageType === "piece") return pieceCount > 0 ? pieceCount : fallbackQuantity;

  return fallbackQuantity;
};

const getEffectiveMaterialQuantity = (row, material) => {
  const usageType = getMaterialUsageType(material);
  const length = Math.max(0, toNumber(row.lengthM, 0));
  const width = Math.max(0, toNumber(row.widthM, 0));
  const pieceCount = Math.max(0, toNumber(row.pieceCount, 0));
  const quantity = getCalculatedMaterialQuantity(row, material);
  const wasteRate = clampPercent(row.wastePercent) / 100;

  if (usageType === "area") {
    const dimensionWasteRate = wasteRate / 2;
    const cuttingArea =
      length * (1 + dimensionWasteRate) * width * (1 + dimensionWasteRate) * pieceCount;

    return cuttingArea > 0 ? cuttingArea : quantity * (1 + dimensionWasteRate) ** 2;
  }

  return quantity * (1 + wasteRate);
};

export default function ProductPage() {
  const [name, setName] = useState("");
  const [routingId, setRoutingId] = useState("");
  const [materials, setMaterials] = useState([]);
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  const [products, setProducts] = useState([]);
  const [routings, setRoutings] = useState([]);
  const [allMaterials, setAllMaterials] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const materialMap = useMemo(
    () =>
      allMaterials.reduce((map, material) => {
        map[material._id] = material;
        return map;
      }, {}),
    [allMaterials]
  );

  const processMap = useMemo(
    () =>
      processes.reduce((map, processItem) => {
        map[processItem._id] = processItem;
        return map;
      }, {}),
    [processes]
  );

  const selectedRouting = useMemo(
    () => routings.find((routing) => getId(routing) === routingId),
    [routingId, routings]
  );

  const routingProcesses = useMemo(() => {
    const uniqueProcesses = new Map();

    (selectedRouting?.steps || []).forEach((step, index) => {
      const processId = getId(step.processId);
      if (!processId || uniqueProcesses.has(processId)) return;

      uniqueProcesses.set(processId, {
        _id: processId,
        name:
          step.processId?.name ||
          processMap[processId]?.name ||
          step.processName ||
          `Процесс ${index + 1}`,
      });
    });

    return [...uniqueProcesses.values()];
  }, [processMap, selectedRouting]);

  const routingProcessIds = useMemo(
    () => new Set(routingProcesses.map((processItem) => processItem._id)),
    [routingProcesses]
  );

  const getUser = useCallback(() => {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  }, []);

  const fetchData = useCallback(async () => {
    const user = getUser();
    if (!user) return;

    const [productRes, routingRes, materialRes, processRes] = await Promise.all([
      fetch(`/api/product?userId=${user.id}`),
      fetch(`/api/routing?userId=${user.id}`),
      fetch(`/api/material?userId=${user.id}`),
      fetch(`/api/process?userId=${user.id}`),
    ]);

    const [productJson, routingJson, materialJson, processJson] = await Promise.all([
      productRes.json(),
      routingRes.json(),
      materialRes.json(),
      processRes.json(),
    ]);

    setProducts(Array.isArray(productJson) ? productJson : []);
    setRoutings(Array.isArray(routingJson) ? routingJson : []);
    setAllMaterials(Array.isArray(materialJson) ? materialJson : []);
    setProcesses(Array.isArray(processJson) ? processJson : []);
  }, [getUser]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, 0);

    return () => clearTimeout(timer);
  }, [fetchData]);

  const getRoutingStepCost = (step) => {
    const duration = toNumber(step.duration, 0);
    const machineCost = ((step.machineId?.costPerHour || 0) / 60) * duration;
    const laborCost = ((step.laborId?.hourlyRate || 0) / 60) * duration;

    return machineCost + laborCost;
  };

  const getRoutingStepUnitDuration = (step) => {
    return toNumber(step.duration, 0);
  };

  const getMaterialFromRow = (row) =>
    row.materialId?.name ? row.materialId : materialMap[getId(row.materialId)];

  const getProcessFromRow = (row) =>
    row.processId?.name ? row.processId : processMap[getId(row.processId)];

  const getMaterialRowCost = (row) => {
    const material = getMaterialFromRow(row);
    return (material?.unitCost || 0) * getEffectiveMaterialQuantity(row, material);
  };

  const getProductCost = (product) => {
    const routingCost = (product.routingId?.steps || []).reduce(
      (sum, step) => sum + getRoutingStepCost(step),
      0
    );
    const materialCost = (product.materials || []).reduce(
      (sum, row) => sum + getMaterialRowCost(row),
      0
    );
    const calculatedCost = routingCost + materialCost;

    return calculatedCost > 0 ? calculatedCost : toNumber(product.cost, 0);
  };

  const getProductCostBreakdown = (product) => {
    const routingCost = (product.routingId?.steps || []).reduce(
      (sum, step) => sum + getRoutingStepCost(step),
      0
    );
    const materialCost = (product.materials || []).reduce(
      (sum, row) => sum + getMaterialRowCost(row),
      0
    );
    const calculatedCost = routingCost + materialCost;
    const totalCost = calculatedCost > 0 ? calculatedCost : toNumber(product.cost, 0);
    const priceValue = toNumber(product.price, 0);
    const profit = priceValue - totalCost;
    const marginPercent = priceValue > 0 ? (profit / priceValue) * 100 : 0;

    return {
      routingCost,
      materialCost,
      totalCost,
      price: priceValue,
      profit,
      marginPercent,
    };
  };

  const getPreparedMaterials = () =>
    materials.map((row) => {
      const material = getMaterialFromRow(row);

      return {
        ...row,
        quantity: getCalculatedMaterialQuantity(row, material),
      };
    });

  const addMaterial = () => {
    setMaterials((prev) => [...prev, getEmptyMaterial()]);
  };

  const updateMaterial = (index, field, value) => {
    const numericFields = [
      "quantity",
      "lengthM",
      "widthM",
      "thicknessM",
      "pieceCount",
    ];

    setMaterials((prev) =>
      prev.map((material, materialIndex) => {
        if (materialIndex !== index) return material;

        if (field === "materialId") {
          return {
            ...getEmptyMaterial(),
            processId: material.processId || "",
            itemName: material.itemName || "",
            materialId: value,
          };
        }

        return {
          ...material,
          [field]:
            field === "wastePercent"
              ? clampPercent(value)
              : numericFields.includes(field)
                ? Math.max(0, toNumber(value, 0))
                : value,
        };
      })
    );
  };

  const removeMaterial = (index) => {
    setMaterials((prev) => prev.filter((_, materialIndex) => materialIndex !== index));
  };

  const handleRoutingChange = (value) => {
    const nextRouting = routings.find((routing) => getId(routing) === value);
    const nextProcessIds = new Set(
      (nextRouting?.steps || []).map((step) => getId(step.processId)).filter(Boolean)
    );

    setRoutingId(value);
    setMaterials((prev) =>
      prev.map((materialRow) =>
        materialRow.processId && !nextProcessIds.has(materialRow.processId)
          ? { ...materialRow, processId: "" }
          : materialRow
      )
    );
  };

  const validateForm = () => {
    if (!name.trim()) return "Бүтээгдэхүүний нэр шаардлагатай";
    if (!routingId) return "Дамжлага сонгоно";
    if (toNumber(price, 0) <= 0) return "Үнэ 0-ээс их байна";

    for (const [index, materialRow] of materials.entries()) {
      const material = getMaterialFromRow(materialRow);
      const quantity = getCalculatedMaterialQuantity(materialRow, material);

      if (!materialRow.materialId) return `${index + 1}-р эд ангийн материалыг сонгоно`;
      if (routingProcessIds.size > 0 && !materialRow.processId) {
        return `${index + 1}-р эд ангийн процесс сонгоно`;
      }
      if (materialRow.processId && !routingProcessIds.has(materialRow.processId)) {
        return `${index + 1}-р эд ангийн процесс сонгосон дамжлагад байхгүй байна`;
      }
      if (quantity <= 0) {
        return `${index + 1}-р эд ангийн тоо хэмжээ 0-ээс их байна`;
      }
      if (clampPercent(materialRow.wastePercent) !== toNumber(materialRow.wastePercent, 0)) {
        return `${index + 1}-р эд ангийн хаягдал 0-100 хооронд байна`;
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

    const res = await fetch("/api/product", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingId,
        userId: user.id,
        name,
        routingId,
        materials: getPreparedMaterials(),
        price,
      }),
    });
    const json = await res.json();

    if (!res.ok) {
      setError(json.message || "Хадгалах үед алдаа гарлаа");
      return;
    }

    handleCancel();
    fetchData();
  };

  const handleEdit = (product) => {
    setName(product.name || "");
    setRoutingId(getId(product.routingId));
    setMaterials(
      (product.materials || []).map((material) => {
        const usageType = getMaterialUsageType(material.materialId);
        const legacyPieceCount =
          usageType === "piece" ? toNumber(material.quantity, 1) : 1;

        return {
          materialId: getId(material.materialId),
          processId: getId(material.processId),
          itemName: material.itemName || "",
          lengthM: material.lengthM || "",
          widthM: material.widthM || "",
          thicknessM: material.thicknessM || "",
          pieceCount: material.pieceCount ?? legacyPieceCount,
          quantity: material.quantity,
          wastePercent: material.wastePercent || 0,
        };
      })
    );
    setPrice(product.price || "");
    setEditingId(product._id);
    setExpandedId(null);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    await fetch(`/api/product?id=${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleCancel = () => {
    setName("");
    setRoutingId("");
    setMaterials([]);
    setPrice("");
    setEditingId(null);
    setExpandedId(null);
    setError("");
  };

  const renderMeasureFields = (materialRow, index, material) => {
    const usageType = getMaterialUsageType(material);

    if (!material) {
      return <span className="text-slate-400">Материал сонгоно</span>;
    }

    if (usageType === "area") {
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            value={materialRow.lengthM || ""}
            onChange={(event) => updateMaterial(index, "lengthM", event.target.value)}
            className={compactInputClass}
            placeholder="Урт м"
          />
          <input
            type="number"
            min="0"
            value={materialRow.widthM || ""}
            onChange={(event) => updateMaterial(index, "widthM", event.target.value)}
            className={compactInputClass}
            placeholder="Өргөн м"
          />
        </div>
      );
    }

    if (usageType === "length") {
      return (
        <input
          type="number"
          min="0"
          value={materialRow.lengthM || ""}
          onChange={(event) => updateMaterial(index, "lengthM", event.target.value)}
          className={compactInputClass}
          placeholder="Урт м"
        />
      );
    }

    if (usageType === "solid") {
      return (
        <div className="grid grid-cols-3 gap-2">
          <input
            type="number"
            min="0"
            value={materialRow.lengthM || ""}
            onChange={(event) => updateMaterial(index, "lengthM", event.target.value)}
            className={compactInputClass}
            placeholder="Урт"
          />
          <input
            type="number"
            min="0"
            value={materialRow.widthM || ""}
            onChange={(event) => updateMaterial(index, "widthM", event.target.value)}
            className={compactInputClass}
            placeholder="Өргөн"
          />
          <input
            type="number"
            min="0"
            value={materialRow.thicknessM || ""}
            onChange={(event) => updateMaterial(index, "thicknessM", event.target.value)}
            className={compactInputClass}
            placeholder="Зузаан"
          />
        </div>
      );
    }

    if (usageType === "liquid") {
      return (
        <input
          type="number"
          min="0"
          step="0.01"
          value={formatInputNumber(materialRow.quantity)}
          onChange={(event) => updateMaterial(index, "quantity", event.target.value)}
          className={compactInputClass}
          placeholder="Литр"
        />
      );
    }

    return <span className="text-slate-400">Ширхэгээр</span>;
  };

  const getBreakdownText = (materialRow, material) => {
    const usageType = getMaterialUsageType(material);
    const count = toNumber(materialRow.pieceCount, 0);

    if (usageType === "area") {
      return `${formatNumber(materialRow.lengthM)}м x ${formatNumber(materialRow.widthM)}м x ${formatNumber(count)}ш`;
    }

    if (usageType === "length") {
      return `${formatNumber(materialRow.lengthM)}м x ${formatNumber(count)}ш`;
    }

    if (usageType === "solid") {
      return `${formatNumber(materialRow.lengthM)}м x ${formatNumber(materialRow.widthM)}м x ${formatNumber(materialRow.thicknessM)}м x ${formatNumber(count)}ш`;
    }

    if (usageType === "liquid") {
      return `${formatNumber(materialRow.quantity)} ${material?.unit || ""}`;
    }

    return `${formatNumber(count)} ш`;
  };

  const getMaterialProcessName = (materialRow) =>
    getProcessFromRow(materialRow)?.name || "Процессгүй";

  const getPlanTypeLabel = (plan) => {
    if (plan.planType === "area") return "Хавтан";
    if (plan.planType === "length") return "Урт материал";
    if (plan.planType === "solid") return "Хатуу мод";

    return "Материал";
  };

  const getPlanSourceSize = (plan) => {
    if (plan.planType === "area") {
      return `${formatNumber(plan.sheetLengthM)}м x ${formatNumber(plan.sheetWidthM)}м`;
    }

    if (plan.planType === "solid") {
      const dimensions = [
        plan.stockLengthM,
        plan.stockWidthM,
        plan.stockThicknessM,
      ]
        .filter((value) => toNumber(value, 0) > 0)
        .map((value) => `${formatNumber(value)}м`);

      return dimensions.length > 0 ? dimensions.join(" x ") : "-";
    }

    return `${formatNumber(plan.stockLengthM)}м`;
  };

  const getPlanUsedValue = (plan) =>
    plan.planType === "area"
      ? toNumber(plan.actualPartArea ?? plan.usedArea, 0)
      : toNumber(plan.usedLength, 0);

  const getPlanUsedText = (plan) =>
    plan.planType === "area"
      ? `${formatNumber(getPlanUsedValue(plan))} м²`
      : `${formatNumber(getPlanUsedValue(plan))} м`;

  const getPlanWasteValue = (plan) =>
    plan.planType === "area"
      ? toNumber(plan.wasteArea, 0) + toNumber(plan.wasteAllowanceArea, 0)
      : toNumber(plan.wasteLength, 0);

  const getPlanWasteText = (plan) =>
    plan.planType === "area"
      ? `${formatNumber(getPlanWasteValue(plan))} м²`
      : `${formatNumber(getPlanWasteValue(plan))} м`;

  const getPlanWastePercent = (plan) => {
    const totalSource =
      plan.planType === "area"
        ? toNumber(plan.sheetCount, 0) * toNumber(plan.sheetArea, 0)
        : toNumber(plan.stockCount, 0) * toNumber(plan.stockLengthM, 0);

    return totalSource > 0 ? (getPlanWasteValue(plan) / totalSource) * 100 : 0;
  };

  const isPlanUnplaced = (plan) => {
    const sourceCount = plan.planType === "area" ? plan.sheetCount : plan.stockCount;

    return (plan.unplaced || []).length > 0 || toNumber(sourceCount, 0) <= 0;
  };

  const getPlanSourceCount = (plan) => {
    if (isPlanUnplaced(plan)) return "Багтсангүй";

    return `${plan.planType === "area" ? plan.sheetCount : plan.stockCount} ш`;
  };

  const renderAreaPlanVisual = (plan) => {
    const visibleSheets = (plan.sheets || []).slice(0, 4);
    const hiddenSheetCount = Math.max(0, (plan.sheets || []).length - visibleSheets.length);
    const partNames = [
      ...new Set((plan.parts || []).map((part) => part.itemName || "Эд анги")),
    ];
    const sheetAspectRatio = `${Math.max(toNumber(plan.sheetLengthM, 1), 0.1)} / ${Math.max(
      toNumber(plan.sheetWidthM, 1),
      0.1
    )}`;

    return (
      <div className="grid overflow-visible gap-4 lg:grid-cols-2">
        {visibleSheets.map((sheet) => {
          const sheetUsedArea = (sheet.placements || []).reduce(
            (sum, part) => sum + toNumber(part.area, 0),
            0
          );
          const sheetWasteArea = Math.max(0, toNumber(plan.sheetArea, 0) - sheetUsedArea);
          const sheetUsagePercent =
            plan.sheetArea > 0 ? (sheetUsedArea / plan.sheetArea) * 100 : 0;

          return (
            <div
              key={sheet.index}
              className="overflow-visible rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
            >
              <div className="mb-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    Хавтан {sheet.index}
                  </p>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                    {formatNumber(sheetUsagePercent)}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{ width: toPercent(sheetUsedArea, plan.sheetArea) }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-slate-500">
                  <span>{formatNumber(sheetUsedArea)} м² ашигласан</span>
                  <span>{formatNumber(sheetWasteArea)} м² хаягдал</span>
                </div>
              </div>

              <div
                className="relative z-0 w-full overflow-visible rounded-lg border border-slate-300 bg-slate-100 shadow-inner"
                style={{
                  aspectRatio: sheetAspectRatio,
                  minHeight: "180px",
                  backgroundImage:
                    "linear-gradient(#e2e8f0 1px, transparent 1px), linear-gradient(90deg, #e2e8f0 1px, transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                {(sheet.placements || []).map((part, index) => {
                  const color = getVisualColor(
                    Math.max(0, partNames.indexOf(part.itemName || "Эд анги"))
                  );
                  const partArea =
                    toNumber(part.placedLengthM, 0) * toNumber(part.placedWidthM, 0);

                  return (
                    <div
                      key={`${part.itemName}-${index}-${part.x}-${part.y}`}
                      className="group absolute z-10 cursor-pointer hover:z-[999]"
                      style={{
                        left: toPercent(part.x, plan.sheetLengthM),
                        top: toPercent(part.y, plan.sheetWidthM),
                        width: toPercent(part.placedLengthM, plan.sheetLengthM),
                        height: toPercent(part.placedWidthM, plan.sheetWidthM),
                      }}
                    >
                      <div
                        className="h-full w-full rounded border shadow-sm ring-1 ring-white/60 transition group-hover:shadow-md"
                        style={{
                          backgroundColor: color.bg,
                          borderColor: color.border,
                          color: color.text,
                        }}
                      />
                      <div className="pointer-events-none absolute left-1 top-1 z-[1000] hidden min-w-40 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-left text-[11px] font-medium leading-snug text-slate-700 shadow-xl group-hover:block">
                        <p className="font-semibold text-slate-950">
                          {part.itemName || "Эд анги"}
                        </p>
                        <p>
                          {formatNumber(part.placedLengthM)}м x {formatNumber(part.placedWidthM)}м
                        </p>
                        <p>{formatNumber(partArea)} м²</p>
                        {part.rotated && <p className="text-slate-500">Эргүүлсэн</p>}
                      </div>
                    </div>
                  );
                })}

              </div>

              {partNames.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2">
                  {partNames.slice(0, 6).map((partName, index) => {
                    const color = getVisualColor(index);

                    return (
                      <div
                        key={partName}
                        className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                          style={{
                            backgroundColor: color.bg,
                            borderColor: color.border,
                          }}
                        />
                        <span className="max-w-28 truncate">{partName}</span>
                      </div>
                    );
                  })}
                  {partNames.length > 6 && (
                    <span className="text-[11px] text-slate-400">
                      +{partNames.length - 6}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {hiddenSheetCount > 0 && (
          <div className="flex min-h-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-500">
            +{hiddenSheetCount} хавтан
          </div>
        )}
      </div>
    );
  };

  const renderLinearPlanVisual = (plan) => {
    const visibleStocks = (plan.stocks || []).slice(0, 4);
    const hiddenStockCount = Math.max(0, (plan.stocks || []).length - visibleStocks.length);

    return (
      <div className="grid gap-3">
        {visibleStocks.map((stock) => {
          const remainingLength = Math.max(0, toNumber(stock.remainingLength, 0));

          return (
            <div
              key={stock.index}
              className="rounded-lg border border-slate-200 bg-white p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="truncate text-xs font-semibold text-slate-700">
                  {plan.planType === "solid" ? "Бэлдэц" : "Урт материал"} {stock.index}
                </p>
                <p className="shrink-0 text-xs text-slate-400">
                  {formatNumber(stock.usedLength)} / {formatNumber(plan.stockLengthM)} м
                </p>
              </div>

              <div className="relative h-12 w-full overflow-hidden rounded-md border border-slate-300 bg-slate-100">
                {(stock.placements || []).map((part, index) => {
                  const color = getVisualColor(index);
                  const title = `${part.itemName || "Эд анги"} · ${formatNumber(
                    part.lengthM
                  )}м`;

                  return (
                    <div
                      key={`${part.itemName}-${index}-${part.startM}`}
                      title={title}
                      className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-r px-1 text-[10px] font-semibold leading-none transition hover:z-10 hover:shadow-md"
                      style={{
                        left: toPercent(part.startM, plan.stockLengthM),
                        width: toPercent(part.lengthM, plan.stockLengthM),
                        backgroundColor: color.bg,
                        borderColor: color.border,
                        color: color.text,
                      }}
                    >
                      <span className="truncate">{part.itemName || "Эд анги"}</span>
                    </div>
                  );
                })}

                {remainingLength > 0 && (
                  <div
                    title={`Хаягдал · ${formatNumber(remainingLength)}м`}
                    className="absolute inset-y-0 flex items-center justify-center overflow-hidden border-l border-dashed border-slate-300 bg-slate-200 px-1 text-[10px] font-medium text-slate-500"
                    style={{
                      left: toPercent(stock.usedLength, plan.stockLengthM),
                      width: toPercent(remainingLength, plan.stockLengthM),
                    }}
                  >
                    <span className="truncate">Хаяг.</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {hiddenStockCount > 0 && (
          <div className="flex h-12 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-500">
            +{hiddenStockCount} эх материал
          </div>
        )}
      </div>
    );
  };

  const renderPreparationVisual = (plan) => (
    <div
      key={`${plan.planType}-${plan.materialId}-visual`}
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {plan.materialName}
          </p>
          <p className="mt-1 truncate text-xs text-slate-400">
            {getPlanTypeLabel(plan)} · {getPlanSourceSize(plan)}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {getPlanSourceCount(plan)}
        </span>
      </div>

      {plan.planType === "area"
        ? renderAreaPlanVisual(plan)
        : renderLinearPlanVisual(plan)}
    </div>
  );

  const total = products.length;
  const profits = products.map((product) => ({
    name: product.name,
    profit: toNumber(product.price, 0) - getProductCost(product),
  }));
  const sorted = [...profits].sort((a, b) => b.profit - a.profit);
  const maxProfitItem = sorted[0];
  const minProfitItem = sorted[sorted.length - 1];

  return (
    <DashboardShell title="Бүтээгдэхүүн">
      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-4 shadow-sm">
          <p className="text-sm font-medium text-slate-300">Нийт бүтээгдэхүүн</p>
          <h2 className="text-3xl font-semibold tracking-tight text-white">{total}</h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-blue-900 bg-gradient-to-br from-blue-950 via-slate-900 to-sky-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-blue-100">Хамгийн ашигтай</p>
            <p className="mt-1 text-xs text-blue-200 truncate">
              {maxProfitItem?.name || "-"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(maxProfitItem?.profit || 0)} ₮
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-900 bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-900 p-4 shadow-sm">
          <div>
            <p className="text-sm font-medium text-emerald-100">Хамгийн бага ашигтай</p>
            <p className="mt-1 text-xs text-emerald-200 truncate">
              {minProfitItem?.name || "-"}
            </p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-white">
            {formatMoney(minProfitItem?.profit || 0)} ₮
          </h2>
        </div>
      </div>

      <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 bg-slate-50 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingId ? "Бүтээгдэхүүн засах" : "Шинэ бүтээгдэхүүн"}
            </h2>
          </div>
        </div>

        <div className="p-6">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[1fr_260px_220px]">
            <div>
              <label className={labelClass}>Нэр</label>
              <input
                placeholder="Жишээ: сандал"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Дамжлага</label>
              <select
                value={routingId}
                onChange={(event) => handleRoutingChange(event.target.value)}
                className={`${inputClass} cursor-pointer`}
              >
                <option value="">Дамжлага сонгох</option>
                {routings.map((routing) => (
                  <option key={routing._id} value={routing._id}>
                    {routing.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Үнэ</label>
              <input
                type="number"
                min="0"
                placeholder="₮"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-800">Эд анги</h3>

              <button
                type="button"
                onClick={addMaterial}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-medium text-blue-600 transition hover:bg-blue-100 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Эд анги нэмэх
              </button>
            </div>

            <div className="overflow-x-auto p-4">
              {materials.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Одоогоор эд анги нэмээгүй байна.
                </div>
              ) : (
                <table className="w-full min-w-[1500px] table-fixed text-sm">
                  <colgroup>
                    <col style={{ width: "16%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "6%" }} />
                    <col style={{ width: "9%" }} />
                    <col style={{ width: "6%" }} />
                    <col style={{ width: "10%" }} />
                    <col style={{ width: "6%" }} />
                  </colgroup>
                  <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                    <tr>
                      <th className="px-4 py-4 font-semibold">Материал</th>
                      <th className="px-4 py-4 font-semibold">Эд анги</th>
                      <th className="px-3 py-4 font-semibold">Процесс</th>
                      <th className="px-3 py-4 font-semibold">Хэмжээ</th>
                      <th className="px-2 py-4 text-center font-semibold">Тоо</th>
                      <th className="px-3 py-4 font-semibold">Нийт</th>
                      <th className="px-2 py-4 font-semibold">Хаягдал %</th>
                      <th className="px-4 py-4 font-semibold">Өртөг</th>
                      <th className="px-4 py-4 text-right font-semibold">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materials.map((materialRow, index) => {
                      const material = getMaterialFromRow(materialRow);
                      const rowCost = getMaterialRowCost(materialRow);
                      const totalQuantity = getCalculatedMaterialQuantity(materialRow, material);
                      const usageType = getMaterialUsageType(material);

                      return (
                        <tr key={index} className="border-t border-slate-200">
                          <td className="px-4 py-3">
                            <select
                              value={materialRow.materialId}
                              onChange={(event) =>
                                updateMaterial(index, "materialId", event.target.value)
                              }
                              className={`${compactInputClass} cursor-pointer`}
                            >
                              <option value="">Сонгох</option>
                              {allMaterials.map((materialItem) => (
                                <option key={materialItem._id} value={materialItem._id}>
                                  {materialItem.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              value={materialRow.itemName || ""}
                              onChange={(event) =>
                                updateMaterial(index, "itemName", event.target.value)
                              }
                              className={compactInputClass}
                              placeholder="Ж: суудал"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <select
                              value={materialRow.processId || ""}
                              onChange={(event) =>
                                updateMaterial(index, "processId", event.target.value)
                              }
                              disabled={!routingId}
                              className={`${compactInputClass} cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                            >
                              <option value="">
                                {routingId ? "Сонгох" : "Эхлээд дамжлага"}
                              </option>
                              {routingProcesses.map((processItem) => (
                                <option key={processItem._id} value={processItem._id}>
                                  {processItem.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-3">
                            {renderMeasureFields(materialRow, index, material)}
                          </td>
                          <td className="px-2 py-3">
                            {usageType === "liquid" ? (
                              <div className="flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-2 text-sm text-slate-400">
                                -
                              </div>
                            ) : (
                              <input
                                type="number"
                                min="0"
                                value={materialRow.pieceCount || ""}
                                onChange={(event) =>
                                  updateMaterial(index, "pieceCount", event.target.value)
                                }
                                className={compactInputClass}
                                placeholder="ш"
                              />
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm text-slate-700">
                              {formatNumber(totalQuantity)} {material?.unit || ""}
                            </div>
                          </td>
                          <td className="px-2 py-3">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={materialRow.wastePercent || ""}
                              onChange={(event) =>
                                updateMaterial(index, "wastePercent", event.target.value)
                              }
                              className={compactInputClass}
                              placeholder="0"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-100 px-3 text-sm font-medium text-slate-900">
                              {formatMoney(rowCost)} ₮
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => removeMaterial(index)}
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

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] table-fixed text-sm">
            <colgroup>
              <col className="w-[28%]" />
              <col className="w-[22%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[8%]" />
            </colgroup>
            <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
              <tr>
                <th className="px-6 py-4 font-semibold">Нэр</th>
                <th className="px-6 py-4 font-semibold">Дамжлага</th>
                <th className="px-6 py-4 font-semibold">Өртөг</th>
                <th className="px-6 py-4 font-semibold">Үнэ</th>
                <th className="px-6 py-4 font-semibold">Ашиг</th>
                <th className="px-6 py-4 text-right font-semibold">Үйлдэл</th>
              </tr>
            </thead>
            <tbody>
              {products.length === 0 ? (
                <tr>
                  <td className="px-6 py-6 text-slate-500" colSpan={6}>
                    Бүтээгдэхүүн бүртгээгүй байна.
                  </td>
                </tr>
              ) : (
                products.map((product) => {
                  const isExpanded = expandedId === product._id;
                  const productBreakdown = getProductCostBreakdown(product);
                  const productCost = productBreakdown.totalCost;
                  const productProfit = productBreakdown.profit;
                  const preparationPlans = buildPreparationPlans(product.materials || []);

                  return (
                    <Fragment key={product._id}>
                      <tr
                        className="border-t border-slate-200 transition hover:bg-slate-50 cursor-pointer"
                        onClick={() =>
                          setExpandedId((prev) =>
                            prev === product._id ? null : product._id
                          )
                        }
                      >
                        <td className="px-6 py-4 font-medium text-slate-900">
                          {product.name || "-"}
                        </td>
                        <td className="px-6 py-4 text-slate-700">
                          {product.routingId?.name || "-"}
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {formatMoney(productCost)} ₮
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-900 whitespace-nowrap">
                          {formatMoney(product.price || 0)} ₮
                        </td>
                        <td
                          className={`px-6 py-4 font-medium whitespace-nowrap ${
                            productProfit >= 0 ? "text-emerald-700" : "text-rose-600"
                          }`}
                        >
                          {formatMoney(productProfit)} ₮
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-3">
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleEdit(product);
                              }}
                              className="rounded-lg border border-blue-100 p-2 hover:bg-blue-50 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-blue-500" />
                            </button>
                            <button
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDelete(product._id);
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
                          <td colSpan={6} className="px-6 py-4">
                            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                              {[
                                {
                                  label: "Материал",
                                  value: `${formatMoney(productBreakdown.materialCost)} ₮`,
                                },
                                {
                                  label: "Процесс",
                                  value: `${formatMoney(productBreakdown.routingCost)} ₮`,
                                },
                                {
                                  label: "Нийт өртөг",
                                  value: `${formatMoney(productBreakdown.totalCost)} ₮`,
                                },
                                {
                                  label: "Үнэ",
                                  value: `${formatMoney(productBreakdown.price)} ₮`,
                                },
                                {
                                  label: "Ашиг",
                                  value: `${formatMoney(productBreakdown.profit)} ₮`,
                                  tone:
                                    productBreakdown.profit >= 0
                                      ? "text-emerald-700"
                                      : "text-rose-600",
                                },
                                {
                                  label: "Ашгийн хувь",
                                  value: `${formatNumber(productBreakdown.marginPercent)}%`,
                                  tone:
                                    productBreakdown.marginPercent >= 0
                                      ? "text-emerald-700"
                                      : "text-rose-600",
                                },
                              ].map((item) => (
                                <div
                                  key={item.label}
                                  className="rounded-xl border border-slate-200 bg-white px-4 py-3"
                                >
                                  <p className="text-xs font-medium text-slate-500">
                                    {item.label}
                                  </p>
                                  <p
                                    className={`mt-1 truncate text-sm font-semibold ${
                                      item.tone || "text-slate-900"
                                    }`}
                                    title={item.value}
                                  >
                                    {item.value}
                                  </p>
                                </div>
                              ))}
                            </div>

                            <div className="grid gap-4">
                              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
                                  Дамжлага
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[640px] table-fixed text-sm">
                                    <colgroup>
                                      <col className="w-[25%]" />
                                      <col className="w-[25%]" />
                                      <col className="w-[25%]" />
                                      <col className="w-[11%]" />
                                      <col className="w-[10%]" />
                                    </colgroup>
                                    <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                                      <tr>
                                        <th className="px-4 py-3 font-semibold">Процесс</th>
                                        <th className="px-3 py-3 font-semibold">Төхөөрөмж</th>
                                        <th className="px-3 py-3 font-semibold">Ажиллах хүч</th>
                                        <th className="px-2 py-3 font-semibold">Хугацаа/ш</th>
                                        <th className="px-3 py-3 text-right font-semibold">Өртөг</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(product.routingId?.steps || []).map((step, index) => {
                                        const stepCost = getRoutingStepCost(step);

                                        return (
                                          <tr
                                            key={index}
                                            className="border-t border-slate-100 first:border-t-0 hover:bg-slate-50"
                                          >
                                            <td className="px-4 py-3 font-medium text-slate-900">
                                              <p className="truncate" title={step.processId?.name || step.processName || `Дамжлага ${index + 1}`}>
                                                {step.processId?.name || step.processName || `Дамжлага ${index + 1}`}
                                              </p>
                                            </td>
                                            <td className="px-3 py-3 text-slate-600">
                                              <p className="truncate" title={step.machineId?.name || "-"}>
                                                {step.machineId?.name || "-"}
                                              </p>
                                            </td>
                                            <td className="px-3 py-3 text-slate-600">
                                              <p className="truncate" title={step.laborId?.name || "-"}>
                                                {step.laborId?.name || "-"}
                                              </p>
                                            </td>
                                            <td className="px-2 py-3 text-slate-600 whitespace-nowrap">
                                              {formatNumber(getRoutingStepUnitDuration(step))} мин
                                            </td>
                                            <td className="px-3 py-3 text-right text-slate-700 whitespace-nowrap">
                                              {formatMoney(stepCost)} ₮
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
                                  Эд анги
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[990px] table-fixed text-sm">
                                    <colgroup>
                                      <col style={{ width: "30%" }} />
                                      <col style={{ width: "13%" }} />
                                      <col style={{ width: "13%" }} />
                                      <col style={{ width: "13%" }} />
                                      <col style={{ width: "13%" }} />
                                      <col style={{ width: "10%" }} />
                                    </colgroup>
                                    <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                                      <tr>
                                        <th className="px-4 py-3 font-semibold">Материал</th>
                                        <th className="px-3 py-3 font-semibold">Орц</th>
                                        <th className="px-2 py-3 font-semibold">Хаягдал</th>
                                        <th className="px-3 py-3 font-semibold">Бодит</th>
                                        <th className="px-3 py-3 font-semibold">Нэгж үнэ</th>
                                        <th className="px-3 py-3 text-right font-semibold">Өртөг</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(product.materials || []).map((materialRow, index) => {
                                        const baseQuantity = getCalculatedMaterialQuantity(
                                          materialRow,
                                          materialRow.materialId
                                        );
                                        const effectiveQuantity = getEffectiveMaterialQuantity(
                                          materialRow,
                                          materialRow.materialId
                                        );
                                        const totalRow =
                                          (materialRow.materialId?.unitCost || 0) *
                                          effectiveQuantity;

                                        return (
                                          <tr
                                            key={index}
                                            className="border-t border-slate-100 align-top first:border-t-0 hover:bg-slate-50"
                                          >
                                            <td className="px-4 py-3 font-medium text-slate-900">
                                              {materialRow.materialId?.name || "-"}
                                              <p className="mt-1 text-xs font-normal text-slate-400">
                                                {materialRow.itemName || "-"} · {getMaterialProcessName(materialRow)} · {getBreakdownText(materialRow, materialRow.materialId)}
                                              </p>
                                            </td>
                                            <td className="px-3 py-3 text-slate-600">
                                              {baseQuantity.toLocaleString("mn-MN", {
                                                maximumFractionDigits: 3,
                                              })} {materialRow.materialId?.unit || ""}
                                            </td>
                                            <td className="px-2 py-3 text-slate-600 whitespace-nowrap">
                                              {toNumber(materialRow.wastePercent, 0).toLocaleString("mn-MN")}%
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                              {effectiveQuantity.toLocaleString("mn-MN", {
                                                maximumFractionDigits: 2,
                                              })} {materialRow.materialId?.unit || ""}
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                              {formatMoney(materialRow.materialId?.unitCost || 0)} ₮
                                            </td>
                                            <td className="px-3 py-3 text-right text-slate-700 whitespace-nowrap">
                                              {formatMoney(totalRow)} ₮
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </div>

                            {preparationPlans.length > 0 && (
                              <div className="mt-4 overflow-visible rounded-xl border border-slate-200 bg-white">
                                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                                  <p className="text-sm font-semibold text-slate-800">
                                    Бэлтгэлийн төлөвлөгөө
                                  </p>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full min-w-[960px] table-fixed text-sm">
                                    <colgroup>
                                      <col style={{ width: "31%" }} />
                                      <col style={{ width: "13%" }} />
                                      <col style={{ width: "17%" }} />
                                      <col style={{ width: "14%" }} />
                                      <col style={{ width: "14%" }} />
                                      <col style={{ width: "11%" }} />
                                    </colgroup>
                                    <thead className="bg-slate-50 text-left text-xs tracking-normal text-slate-500">
                                      <tr>
                                        <th className="px-4 py-3 font-semibold">Материал</th>
                                        <th className="px-3 py-3 font-semibold">Төрөл</th>
                                        <th className="px-3 py-3 font-semibold">Эх хэмжээ</th>
                                        <th className="px-3 py-3 font-semibold">Ашигласан</th>
                                        <th className="px-3 py-3 font-semibold">Хаягдал</th>
                                        <th className="px-3 py-3 font-semibold">Эх материал</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {preparationPlans.map((plan) => {
                                        const planUnplaced = isPlanUnplaced(plan);

                                        return (
                                          <tr
                                            key={`${plan.planType}-${plan.materialId}`}
                                            className={`border-t border-slate-100 first:border-t-0 ${
                                              planUnplaced
                                                ? "bg-rose-50/60 hover:bg-rose-50"
                                                : "hover:bg-slate-50"
                                            }`}
                                          >
                                            <td className="px-4 py-3 font-medium text-slate-900">
                                              {plan.materialName}
                                              <p className="mt-1 text-xs font-normal text-slate-400">
                                                {plan.parts.length} эд анги
                                              </p>
                                              {planUnplaced && (
                                                <p className="mt-1 text-xs font-medium text-rose-600">
                                                  {(plan.unplaced || []).length} эд анги багтсангүй
                                                </p>
                                              )}
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                              {getPlanTypeLabel(plan)}
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                              {getPlanSourceSize(plan)}
                                            </td>
                                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                                              {getPlanUsedText(plan)}
                                            </td>
                                          <td className="px-3 py-3 text-rose-600 whitespace-nowrap">
                                            {getPlanWasteText(plan)}
                                            <p className="text-xs text-rose-400">
                                              {formatNumber(getPlanWastePercent(plan))}%
                                            </p>
                                            {plan.planType === "area" &&
                                              toNumber(plan.wasteAllowanceArea, 0) > 0 && (
                                                <p className="text-xs text-slate-400">
                                                  зүсэлт {formatNumber(plan.wasteAllowanceArea)} м²
                                                </p>
                                              )}
                                          </td>
                                          <td className="px-3 py-3 font-medium whitespace-nowrap">
                                              <span
                                                className={
                                                  planUnplaced
                                                    ? "inline-flex rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200"
                                                    : "text-slate-900"
                                                }
                                              >
                                                {getPlanSourceCount(plan)}
                                              </span>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                                <div className="relative z-20 overflow-visible border-t border-slate-200 bg-slate-50 px-4 py-4">
                                  <div className="mb-3 flex items-center justify-between gap-3">
                                    <p className="text-sm font-semibold text-slate-800">
                                      Зураглал
                                    </p>
                                    <p className="text-xs font-medium text-slate-500">
                                      {preparationPlans.length} төлөвлөгөө
                                    </p>
                                  </div>
                                  <div className="grid overflow-visible gap-4 xl:grid-cols-2">
                                    {preparationPlans.map((plan) =>
                                      renderPreparationVisual(plan)
                                    )}
                                  </div>
                                </div>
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
