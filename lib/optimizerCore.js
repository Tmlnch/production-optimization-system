import { buildCuttingPlans, buildGlobalCuttingReport } from "./cuttingStock.js";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const roundMoney = (value) => Math.round((toNumber(value, 0) + Number.EPSILON) * 100) / 100;

const parseTimeToMinutes = (value, fallback = "09:00") => {
  const [hour, minute] = String(value || fallback).split(":").map(Number);
  const safeHour = Number.isInteger(hour) ? Math.min(23, Math.max(0, hour)) : 9;
  const safeMinute = Number.isInteger(minute) ? Math.min(59, Math.max(0, minute)) : 0;

  return safeHour * 60 + safeMinute;
};

const isValidTimeString = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");

const getBreakAfterMinutes = (calendar = {}) => {
  if (
    calendar.breakAfterMinutes !== undefined &&
    calendar.breakAfterMinutes !== null &&
    calendar.breakAfterMinutes !== ""
  ) {
    return Math.min(720, Math.max(0, toNumber(calendar.breakAfterMinutes, 240)));
  }

  if (calendar.breakStartTime) {
    const shiftStart = parseTimeToMinutes(calendar.shiftStartTime, "09:00");
    const breakStart = parseTimeToMinutes(calendar.breakStartTime, "13:00");
    const offset = breakStart >= shiftStart
      ? breakStart - shiftStart
      : breakStart + 1440 - shiftStart;

    return Math.min(720, Math.max(0, offset));
  }

  return 240;
};

const alignTimeToShift = (timeValue, shiftStartMinutes) => {
  let minutes = parseTimeToMinutes(timeValue, "00:00");

  while (minutes < shiftStartMinutes) {
    minutes += 1440;
  }

  return minutes;
};

const getShiftBreakStartMinutes = (calendar = {}, shiftIndex = 0, shiftStartMinutes = 0) => {
  const row = Array.isArray(calendar.shiftBreaks)
    ? calendar.shiftBreaks[shiftIndex]
    : null;
  const startTime = typeof row === "string" ? row : row?.startTime;

  if (isValidTimeString(startTime)) {
    return alignTimeToShift(startTime, shiftStartMinutes);
  }

  return shiftStartMinutes + getBreakAfterMinutes(calendar);
};

const getBreakDurationMinutes = (calendar = {}) => {
  if (
    calendar.breakDurationMinutes === undefined ||
    calendar.breakDurationMinutes === null ||
    calendar.breakDurationMinutes === ""
  ) {
    return 60;
  }

  return Math.min(240, Math.max(0, toNumber(calendar.breakDurationMinutes, 0)));
};

const getCalendarBreakMinutes = (calendar = {}) => {
  const shiftHours = Math.max(0, toNumber(calendar?.shiftHours, 8));
  const shiftCount = Math.max(1, Math.floor(toNumber(calendar?.shiftCount, 1)));
  const shiftStartMinutes = parseTimeToMinutes(calendar?.shiftStartTime, "09:00");
  const shiftMinutes = shiftHours * 60;
  const breakDuration = getBreakDurationMinutes(calendar);
  let totalBreakMinutes = 0;

  if (shiftHours <= 0 || breakDuration <= 0) return 0;

  for (let shiftIndex = 0; shiftIndex < shiftCount; shiftIndex += 1) {
    const shiftStart = shiftStartMinutes + shiftIndex * shiftMinutes;
    const shiftEnd = shiftStart + shiftMinutes;
    const breakStart = getShiftBreakStartMinutes(calendar, shiftIndex, shiftStart);
    const breakEnd = breakStart + breakDuration;

    totalBreakMinutes += Math.max(
      0,
      Math.min(shiftEnd, breakEnd) - Math.max(shiftStart, breakStart)
    );
  }

  return totalBreakMinutes;
};

const getCalendarCapacityHours = (calendar, availableTime) => {
  const workingDays = Math.max(0, toNumber(calendar?.workingDays, 0));
  const shiftCount = Math.max(1, toNumber(calendar?.shiftCount, 1));
  const shiftHours = Math.max(0, toNumber(calendar?.shiftHours, 8));
  const grossMinutes = Math.max(0, shiftHours * shiftCount * 60);
  const productiveRatio =
    grossMinutes > 0
      ? Math.max(0, grossMinutes - getCalendarBreakMinutes(calendar)) / grossMinutes
      : 1;
  const grossHoursPerDay = Math.max(0, toNumber(availableTime, shiftHours * shiftCount));
  const hoursPerDay = grossHoursPerDay * productiveRatio;

  return hoursPerDay * workingDays;
};

const getCalendarStock = (material, calendarId) => {
  const stockRows = Array.isArray(material?.stockByCalendar)
    ? material.stockByCalendar
    : [];
  const getStockQuantity = (row = {}) => {
    const hasInputQuantity =
      row.inputQuantity !== undefined &&
      row.inputQuantity !== null &&
      row.inputQuantity !== "";

    if (hasInputQuantity) return toNumber(row.inputQuantity, 0);

    return toNumber(row.stock, 0) / (getMaterialStockMultiplier(material) || 1);
  };
  const row = stockRows.find(
    (item) => getId(item.calendarId) === calendarId
  );

  if (row) return getStockQuantity(row);

  if (stockRows.length > 0) return 0;

  return toNumber(material?.stock, 0);
};

const getMaterialUsageType = (material = {}) => {
  if (material.usageType === "volume") {
    return material.unit === "м³" ? "solid" : "liquid";
  }

  return material.usageType || "piece";
};

const getMaterialStockMultiplier = (material = {}) => {
  const usageType = getMaterialUsageType(material);

  if (usageType === "area") {
    return toNumber(material.sheetLengthM ?? material.sheetLengthMm, 0) *
      toNumber(material.sheetWidthM ?? material.sheetWidthMm, 0);
  }

  if (usageType === "length") {
    return toNumber(material.rollLengthM, 0);
  }

  if (usageType === "piece" || usageType === "liquid") {
    return toNumber(material.packageQuantity, 0) || 1;
  }

  if (usageType === "solid") {
    return toNumber(material.dimensionLengthM ?? material.dimensionLengthMm, 0) *
      toNumber(material.dimensionWidthM ?? material.dimensionWidthMm, 0) *
      toNumber(material.dimensionThicknessM ?? material.dimensionThicknessMm, 0);
  }

  return 1;
};

const getMaterialCapacity = (material, calendarId) =>
  getCalendarStock(material, calendarId) * (getMaterialStockMultiplier(material) || 1);

const getDemandMap = (demands = [], calendarId = "") => {
  const demandMap = new Map();

  demands.forEach((demand) => {
    if (calendarId && getId(demand.calendarId) && getId(demand.calendarId) !== calendarId) {
      return;
    }

    const productId = getId(demand.productId);
    if (!productId) return;

    demandMap.set(
      productId,
      toNumber(demandMap.get(productId), 0) + toNumber(demand.quantity, 0)
    );
  });

  return demandMap;
};

const clampPercent = (value) => Math.min(100, Math.max(0, toNumber(value, 0)));

const getEffectiveMaterialQuantity = (row) => {
  const material = row.materialId?.name ? row.materialId : row.material;
  const usageType = getMaterialUsageType(material);
  const quantity = toNumber(row.quantity, 0);
  const wasteRate = clampPercent(row.wastePercent) / 100;

  if (usageType === "area") {
    const length = Math.max(0, toNumber(row.lengthM, 0));
    const width = Math.max(0, toNumber(row.widthM, 0));
    const pieceCount = Math.max(0, toNumber(row.pieceCount, 0));
    const dimensionWasteRate = wasteRate / 2;
    const cuttingArea =
      length * (1 + dimensionWasteRate) * width * (1 + dimensionWasteRate) * pieceCount;

    return cuttingArea > 0 ? cuttingArea : quantity * (1 + dimensionWasteRate) ** 2;
  }

  return quantity * (1 + wasteRate);
};

const getStepDuration = (step, quantity = 1) => {
  const setupTime = toNumber(step.setupTime, 0);
  const duration = toNumber(step.duration, 0);
  const amount = Math.max(1, Math.floor(toNumber(quantity, 1)));

  return setupTime + duration * amount;
};

const getStepAverageDuration = (step, quantity = 1) => {
  const amount = Math.max(1, Math.floor(toNumber(quantity, 1)));

  return getStepDuration(step, amount) / amount;
};

const calculateProductCost = (
  product,
  materialUsages = [],
  resourceMap = new Map(),
  quantityForCost = 1
) => {
  const storedCost = toNumber(product?.cost, 0);
  const costingQuantity = Math.max(1, Math.floor(toNumber(quantityForCost, 1)));

  // Хадгалсан өртөг байхгүй үед route + material дээр тулгуурлан нэгж өртөг сэргээнэ.
  const routingCost = (product?.routingId?.steps || []).reduce((sum, step) => {
    const stepDuration = getStepAverageDuration(step, costingQuantity);
    const machineCost = (toNumber(step.machineId?.costPerHour, 0) / 60) * stepDuration;
    const laborCost = (toNumber(step.laborId?.hourlyRate, 0) / 60) * stepDuration;

    return sum + machineCost + laborCost;
  }, 0);

  const materialCost = materialUsages.length
    ? materialUsages.reduce((sum, usage) => {
        const resource = resourceMap.get(usage.resourceId);
        return sum + toNumber(resource?.costRate, 0) * toNumber(usage.amount, 0);
      }, 0)
    : (product?.materials || []).reduce((sum, row) => {
        return sum + toNumber(row.materialId?.unitCost, 0) * getEffectiveMaterialQuantity(row);
      }, 0);

  const calculatedCost = routingCost + materialCost;

  return calculatedCost > 0 ? calculatedCost : storedCost;
};

const getRoutingSteps = (product) =>
  (product?.routingId?.steps || [])
    .map((step, index) => {
      const duration = toNumber(step.duration, 0);
      const machineId = getId(step.machineId);
      const laborId = getId(step.laborId);

      return {
        order: toNumber(step.order, index + 1),
        processId: getId(step.processId),
        processName: step.processId?.name || step.processName || `Процесс ${index + 1}`,
        setupTime: toNumber(step.setupTime, 0),
        duration,
        machineId,
        machineName: step.machineId?.name || "",
        laborId,
        laborName: step.laborId?.name || "",
      };
    })
    .filter((step) => step.duration > 0 && (step.machineId || step.laborId))
    .sort((left, right) => left.order - right.order);

const getProductMaterialUsages = (product, quantityForCutting = 1) => {
  const rows = product?.materials || [];
  const usages = [];
  const cuttingPlanMaterialIds = new Set();
  const cuttingPlans = buildCuttingPlans(rows, quantityForCutting);
  const quantity = Math.max(1, Math.floor(toNumber(quantityForCutting, 1)));
  const getUnitsPerSheet = (materialId) => {
    let bestQuantity = 1;

    for (let testQuantity = 1; testQuantity <= quantity; testQuantity += 1) {
      const plan = buildCuttingPlans(rows, testQuantity).find(
        (item) => item.materialId === materialId
      );

      if (!plan || plan.sheetCount > 1 || plan.unplaced?.length) break;
      bestQuantity = testQuantity;
    }

    return bestQuantity;
  };

  cuttingPlans.forEach((plan) => {
    const plannedQuantity =
      plan.sheetCount > 0 && plan.sheetArea > 0
        ? plan.sheetCount * plan.sheetArea
        : plan.requiredArea;
    const amount = plannedQuantity / quantity;

    if (plan.materialId && amount > 0) {
      usages.push({
        resourceId: `material:${plan.materialId}`,
        amount,
        source: "cuttingStock",
        sheetCount: plan.sheetCount,
        sheetArea: plan.sheetArea,
        demandQuantity: quantity,
        unitsPerSheet: getUnitsPerSheet(plan.materialId),
        requiredArea: plan.requiredArea,
        reusableArea: plan.reusableArea,
        reusablePercent: plan.reusablePercent,
        wasteArea: plan.wasteArea,
      });
      cuttingPlanMaterialIds.add(plan.materialId);
    }
  });

  rows.forEach((row) => {
    const materialId = getId(row.materialId);
    const material = row.materialId?.name ? row.materialId : row.material;
    const usageType = getMaterialUsageType(material);

    if (!materialId || cuttingPlanMaterialIds.has(materialId)) return;

    const amount = getEffectiveMaterialQuantity(row);

    if (amount > 0 || usageType === "area") {
      usages.push({ resourceId: `material:${materialId}`, amount });
    }
  });

  return usages;
};

const getProductTimeUsages = (product, quantity) => {
  const amount = Math.max(0, Math.floor(toNumber(quantity, 0)));
  const usages = [];

  if (amount <= 0) return usages;

  (product.steps || []).forEach((step) => {
    const stepDuration = getStepDuration(step, amount);
    const routingStepUsage = {
      source: "routingStep",
      stepOrder: step.order,
      processId: step.processId,
      processName: step.processName,
      setupTime: toNumber(step.setupTime, 0),
      duration: toNumber(step.duration, 0),
      setupDuration: toNumber(step.setupTime, 0),
      runDuration: toNumber(step.duration, 0) * amount,
    };

    if (step.machineId) {
      usages.push({
        resourceId: `machine:${step.machineId}`,
        amount: stepDuration,
        resourceKind: "machine",
        ...routingStepUsage,
      });
    }

    if (step.laborId) {
      usages.push({
        resourceId: `labor:${step.laborId}`,
        amount: stepDuration,
        resourceKind: "labor",
        ...routingStepUsage,
      });
    }
  });

  return usages;
};

const getResourceUsageCost = (usage, resourceMap) => {
  const resource = resourceMap.get(usage.resourceId);
  const costRate = toNumber(resource?.costRate, 0);
  const amount = toNumber(usage.amount, 0);

  if (resource?.type === "machine" || resource?.type === "labor") {
    return (costRate / 60) * amount;
  }

  return costRate * amount;
};

export const getActualProductUsages = (product, quantity) => {
  const amount = Math.max(0, Math.floor(toNumber(quantity, 0)));
  const usages = [];

  if (amount <= 0) return usages;

  usages.push(...getProductTimeUsages(product, amount));

  getProductMaterialUsages(product, amount).forEach((usage) => {
    usages.push({
      ...usage,
      amount: usage.amount * amount,
    });
  });

  return usages;
};

const aggregateResourceUsages = (usages = []) => {
  const totals = new Map();

  usages.forEach((usage) => {
    totals.set(
      usage.resourceId,
      toNumber(totals.get(usage.resourceId), 0) + toNumber(usage.amount, 0)
    );
  });

  return [...totals.entries()].map(([resourceId, amount]) => ({
    resourceId,
    amount,
  }));
};

export const getProductResourceUsages = (product, quantity) =>
  aggregateResourceUsages(getActualProductUsages(product, quantity));

export const getProductIncrementalResourceUsages = (
  product,
  currentQuantity,
  nextQuantity
) => {
  const currentUsage = new Map(
    getProductResourceUsages(product, currentQuantity).map((usage) => [
      usage.resourceId,
      usage.amount,
    ])
  );

  return getProductResourceUsages(product, nextQuantity)
    .map((usage) => ({
      ...usage,
      amount: usage.amount - toNumber(currentUsage.get(usage.resourceId), 0),
    }))
    .filter((usage) => usage.amount > 0.000001);
};

export const createOptimizationModel = ({
  calendar,
  products = [],
  demands = [],
  machines = [],
  labors = [],
  materials = [],
}) => {
  const calendarId = getId(calendar);
  const demandMap = getDemandMap(demands, calendarId);
  const resources = [];
  const resourceMap = new Map();

  // Machine, labor, material-г solver-д ижил хэлбэртэй resource болгон нэгтгэнэ.
  machines.forEach((machine) => {
    const rawId = getId(machine);
    if (!rawId) return;

    const parallelUnits = Math.max(1, Math.floor(toNumber(machine.parallelUnits, 1)));
    const resource = {
      id: `machine:${rawId}`,
      rawId,
      type: "machine",
      label: "Төхөөрөмж",
      name: machine.name || "Төхөөрөмж",
      unit: "мин",
      capacity: getCalendarCapacityHours(calendar, machine.availableTime) * parallelUnits * 60,
      costRate: toNumber(machine.costPerHour, 0),
      parallelUnits,
    };

    resources.push(resource);
    resourceMap.set(resource.id, resource);
  });

  labors.forEach((labor) => {
    const rawId = getId(labor);
    if (!rawId) return;

    const resource = {
      id: `labor:${rawId}`,
      rawId,
      type: "labor",
      label: "Ажиллах хүч",
      name: labor.name || "Ажиллах хүч",
      unit: "мин",
      capacity: getCalendarCapacityHours(calendar, labor.availableTime) * 60,
      costRate: toNumber(labor.hourlyRate, 0),
    };

    resources.push(resource);
    resourceMap.set(resource.id, resource);
  });

  materials.forEach((material) => {
    const rawId = getId(material);
    if (!rawId) return;

    const resource = {
      id: `material:${rawId}`,
      rawId,
      type: "material",
      label: "Материал",
      name: material.name || "Материал",
      unit: material.unit || "",
      capacity: getMaterialCapacity(material, calendarId),
      costRate: toNumber(material.unitCost, 0),
      stockQuantity: getCalendarStock(material, calendarId),
      stockUnit: "ширхэг",
      stockMultiplier: getMaterialStockMultiplier(material) || 1,
    };

    resources.push(resource);
    resourceMap.set(resource.id, resource);
  });

  const modelProducts = products
    .map((product, index) => {
      const productId = getId(product);
      const demand = Math.max(0, Math.floor(toNumber(demandMap.get(productId), 0)));
      const price = toNumber(product.price, 0);
      const steps = getRoutingSteps(product);
      const materialUsages = getProductMaterialUsages(product, Math.max(1, demand));
      const cost = calculateProductCost(product, materialUsages, resourceMap, Math.max(1, demand));
      const usages = [];

      // Routing алхам бүрээс machine/labor минутын хэрэглээг цуглуулна.
      steps.forEach((step) => {
        const stepDuration = toNumber(step.duration, 0);
        const routingStepUsage = {
          source: "routingStep",
          stepOrder: step.order,
          processId: step.processId,
          processName: step.processName,
          setupTime: step.setupTime,
          duration: step.duration,
        };

        if (step.machineId) {
          usages.push({
            resourceId: `machine:${step.machineId}`,
            amount: stepDuration,
            resourceKind: "machine",
            ...routingStepUsage,
          });
        }

        if (step.laborId) {
          usages.push({
            resourceId: `labor:${step.laborId}`,
            amount: stepDuration,
            resourceKind: "labor",
            ...routingStepUsage,
          });
        }
      });

      // Product дээр заасан материалын орцыг resource usage болгон нэмнэ.
      usages.push(...materialUsages);

      return {
        id: productId,
        variable: `x_${index}`,
        name: product.name || `Бүтээгдэхүүн ${index + 1}`,
        demand,
        price,
        cost,
        unitProfit: price - cost,
        routingId: getId(product.routingId),
        materials: product.materials || [],
        steps,
        usages: usages.filter((usage) => resourceMap.has(usage.resourceId)),
      };
    })
    // Эрэлтгүй эсвэл ашиггүй бүтээгдэхүүнийг optimization model-оос хасна.
    .filter((product) => product.id && product.demand > 0 && product.unitProfit > 0);

  return {
    calendar,
    products: modelProducts,
    resources,
  };
};

const createEmptyCuttingReport = () => ({
  mode: "skipped",
  summary: {
    newSheetCount: 0,
    newSheetArea: 0,
    reusedOffcutCount: 0,
    reusedOffcutArea: 0,
    reusedPartArea: 0,
    createdOffcutCount: 0,
    createdOffcutArea: 0,
    immediateWasteArea: 0,
    remainingOffcutArea: 0,
    totalWasteArea: 0,
    unplacedPartCount: 0,
  },
  products: [],
  materials: [],
  remainingOffcuts: [],
});

export const buildOptimizationResult = ({
  model,
  quantities,
  algorithm,
  status = "ok",
  includeCuttingReport = true,
}) => {
  const resourceMap = new Map(
    model.resources.map((resource) => [resource.id, resource])
  );
  const usageByResource = new Map(
    model.resources.map((resource) => [resource.id, 0])
  );
  const plan = [];
  const unmet = [];

  let totalRevenue = 0;
  let totalCost = 0;
  let totalProfit = 0;
  let lostProfit = 0;
  let producedUnits = 0;
  let demandedUnits = 0;
  const plannedQuantities = new Map(
    model.products.map((product) => {
      const rawQuantity = toNumber(quantities[product.id] ?? quantities[product.variable], 0);
      const quantity = Math.max(0, Math.min(product.demand, Math.floor(rawQuantity)));

      return [product.id, quantity];
    })
  );
  const cuttingReport = includeCuttingReport
    ? buildGlobalCuttingReport({
        products: model.products,
        quantities: plannedQuantities,
      })
    : createEmptyCuttingReport();
  const cuttingUsageByProduct = new Map();

  cuttingReport.products.forEach((productReport) => {
    cuttingUsageByProduct.set(
      productReport.productId,
      productReport.materials
        .filter((materialReport) => materialReport.newSheetArea > 0)
        .map((materialReport) => ({
          resourceId: materialReport.resourceId,
          amount: materialReport.newSheetArea,
          source: "cuttingReuse",
        }))
    );
  });

  model.products.forEach((product) => {
    const quantity = plannedQuantities.get(product.id) || 0;
    const missing = Math.max(0, product.demand - quantity);
    const revenue = quantity * product.price;
    const cuttingUsages = cuttingUsageByProduct.get(product.id) || [];
    const actualUsages = [
      ...getActualProductUsages(product, quantity).filter(
        (usage) => !includeCuttingReport || usage.source !== "cuttingStock"
      ),
      ...cuttingUsages,
    ];
    const actualCost = actualUsages.reduce(
      (sum, usage) => sum + getResourceUsageCost(usage, resourceMap),
      0
    );
    const cost = actualCost > 0 ? actualCost : quantity * product.cost;
    const profit = revenue - cost;
    const unitProfit = quantity > 0 ? profit / quantity : product.unitProfit;

    demandedUnits += product.demand;
    producedUnits += quantity;
    totalRevenue += revenue;
    totalCost += cost;
    totalProfit += profit;
    lostProfit += missing * product.unitProfit;

    // Solver/heuristic-ийн сонгосон quantity-гаар бодит ашиглалт ба санхүүгийн дүнг сэргээнэ.
    actualUsages.forEach((usage) => {
      usageByResource.set(
        usage.resourceId,
        toNumber(usageByResource.get(usage.resourceId), 0) + usage.amount
      );
    });

    if (quantity > 0) {
      plan.push({
        productId: product.id,
        name: product.name,
        demand: product.demand,
        quantity,
        unmet: missing,
        unitProfit: roundMoney(unitProfit),
        totalRevenue: roundMoney(revenue),
        totalCost: roundMoney(cost),
        totalProfit: roundMoney(profit),
        routingId: product.routingId,
        steps: product.steps,
      });
    }

    if (missing > 0) {
      unmet.push({
        productId: product.id,
        name: product.name,
        demand: product.demand,
        quantity,
        unmet: missing,
        lostProfit: roundMoney(missing * product.unitProfit),
      });
    }
  });

  const resourceUsage = model.resources.map((resource) => {
    const used = toNumber(usageByResource.get(resource.id), 0);
    const percent = resource.capacity > 0 ? (used / resource.capacity) * 100 : 0;

    return {
      ...resource,
      used: roundMoney(used),
      capacity: roundMoney(resource.capacity),
      percent: roundMoney(percent),
      left: roundMoney(Math.max(0, resource.capacity - used)),
    };
  });
  const capacityWarnings = resourceUsage
    .filter((resource) => resource.capacity > 0 && resource.used - resource.capacity > 0.01)
    .map((resource) => ({
      resourceId: resource.id,
      type: resource.type,
      name: resource.name,
      unit: resource.unit,
      used: resource.used,
      capacity: resource.capacity,
      over: roundMoney(resource.used - resource.capacity),
      percent: resource.percent,
    }));

  const bottleneck = resourceUsage.reduce((best, resource) => {
    if (!best || resource.percent > best.percent) return resource;
    return best;
  }, null);

  // UI дээр харуулахад бэлэн нэгтгэсэн optimization result буцаана.
  return {
    algorithm,
    status: capacityWarnings.length ? "capacity_warning" : status,
    plan,
    unmet,
    resourceUsage,
    capacityWarnings,
    bottleneck,
    cuttingReport,
    totalRevenue: roundMoney(totalRevenue),
    totalCost: roundMoney(totalCost),
    totalProfit: roundMoney(totalProfit),
    lostProfit: roundMoney(lostProfit),
    producedUnits,
    demandedUnits,
  };
};

const EPSILON = 0.000001;

const getPlannedQuantity = (quantities = {}, product = {}) =>
  Math.max(0, Math.floor(toNumber(quantities[product.id] ?? quantities[product.variable], 0)));

const hasCuttingConflict = (result) =>
  toNumber(result?.cuttingReport?.summary?.unplacedPartCount, 0) > 0;

const isFeasibleResult = (result) =>
  result &&
  !result.capacityWarnings?.length &&
  !hasCuttingConflict(result);

export const buildFeasibleOptimizationResult = ({
  model,
  quantities,
  algorithm,
  status = "ok",
  includeCuttingReport = true,
}) => {
  const nextQuantities = { ...quantities };
  let result = buildOptimizationResult({
    model,
    quantities: nextQuantities,
    algorithm,
    status,
    includeCuttingReport: false,
  });
  let changed = false;
  let guard =
    model.products.reduce(
      (sum, product) => sum + Math.max(0, Math.floor(toNumber(product.demand, 0))),
      0
    ) *
      2 +
    1;

  while (!isFeasibleResult(result) && guard > 0) {
    guard -= 1;

    const product = [...model.products]
      .filter((item) => getPlannedQuantity(nextQuantities, item) > 0)
      .sort((left, right) => left.unitProfit - right.unitProfit)[0];

    if (!product) break;

    nextQuantities[product.id] = getPlannedQuantity(nextQuantities, product) - 1;
    changed = true;
    result = buildOptimizationResult({
      model,
      quantities: nextQuantities,
      algorithm,
      status: "feasible",
      includeCuttingReport: false,
    });
  }

  guard =
    model.products.reduce(
      (sum, product) =>
        sum +
        Math.max(
          0,
          Math.floor(toNumber(product.demand, 0)) - getPlannedQuantity(nextQuantities, product)
        ),
      0
    ) + 1;

  while (isFeasibleResult(result) && guard > 0) {
    guard -= 1;

    const currentProfit = toNumber(result.totalProfit, 0);
    let bestCandidate = null;

    model.products
      .filter((product) => getPlannedQuantity(nextQuantities, product) < product.demand)
      .forEach((product) => {
        const candidateQuantities = {
          ...nextQuantities,
          [product.id]: getPlannedQuantity(nextQuantities, product) + 1,
        };
        const candidateResult = buildOptimizationResult({
          model,
          quantities: candidateQuantities,
          algorithm,
          status: "feasible",
          includeCuttingReport: false,
        });

        if (!isFeasibleResult(candidateResult)) return;
        if (toNumber(candidateResult.totalProfit, 0) <= currentProfit + EPSILON) return;

        if (
          !bestCandidate ||
          toNumber(candidateResult.totalProfit, 0) >
            toNumber(bestCandidate.result.totalProfit, 0) + EPSILON
        ) {
          bestCandidate = {
            quantities: candidateQuantities,
            result: candidateResult,
          };
        }
      });

    if (!bestCandidate) break;

    Object.assign(nextQuantities, bestCandidate.quantities);
    result = bestCandidate.result;
    changed = true;
  }

  return buildOptimizationResult({
    model,
    quantities: nextQuantities,
    algorithm,
    status: changed ? result.status || "feasible" : status,
    includeCuttingReport,
  });
};

export const emptyOptimizationResult = (algorithm, message = "Оновчлох өгөгдөл олдсонгүй") => ({
  algorithm,
  status: "empty",
  message,
  plan: [],
  unmet: [],
  resourceUsage: [],
  capacityWarnings: [],
  bottleneck: null,
  totalRevenue: 0,
  totalCost: 0,
  totalProfit: 0,
  lostProfit: 0,
  producedUnits: 0,
  demandedUnits: 0,
});
