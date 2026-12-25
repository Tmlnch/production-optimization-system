import { NextResponse } from "next/server";
import mongoose from "mongoose";

import { flattenDemandDocuments, getId } from "@/lib/demandUtils";
import { connectMongoDB } from "@/lib/mongodb";
import { buildOptimizationResult, createOptimizationModel } from "@/lib/optimizerCore";
import { fastestOptimize } from "@/lib/fastest";
import { greedyOptimize } from "@/lib/greedy";
import { milpOptimize } from "@/lib/milp";
import { quickestOptimize } from "@/lib/quickest";
import { createSchedule } from "@/lib/scheduler";
import { softOptimize } from "@/lib/soft";

import Calendar from "@/models/calendar";
import Demand from "@/models/demand";
import Product from "@/models/product";
import Routing from "@/models/routing";
import Process from "@/models/process";
import Machine from "@/models/machine";
import Labor from "@/models/labor";
import Material from "@/models/material";

export const runtime = "nodejs";

const isValidObjectId = (value) => value && mongoose.Types.ObjectId.isValid(value);

const getRequestParams = async (req) => {
  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    return {
      userId: body.userId,
      calendarId: body.calendarId,
      mode: body.mode,
      algorithm: body.algorithm,
      quantities: body.quantities,
      includeSchedule: body.includeSchedule !== false,
    };
  }

  const { searchParams } = new URL(req.url);

  return {
    userId: searchParams.get("userId"),
    calendarId: searchParams.get("calendarId"),
    mode: searchParams.get("mode"),
    algorithm: searchParams.get("algorithm"),
    quantities: null,
    includeSchedule: searchParams.get("includeSchedule") !== "false",
  };
};

const getCalendar = async (userId, calendarId) => {
  if (calendarId) {
    if (!isValidObjectId(calendarId)) {
      throw new Error("Календарын дугаар буруу байна");
    }

    return Calendar.findOne({ _id: calendarId, userId }).lean();
  }

  return Calendar.findOne({ userId }).sort({ createdAt: -1 }).lean();
};

const getOptimizeData = async ({ userId, calendarId }) => {
  if (!isValidObjectId(userId)) {
    throw new Error("userId буруу байна");
  }

  const calendar = await getCalendar(userId, calendarId);

  if (!calendar) {
    throw new Error("Оновчлох календарь олдсонгүй");
  }

  const [products, rawDemands, machines, labors, materials] = await Promise.all([
    Product.find({ userId })
      .populate({
        path: "routingId",
        model: Routing,
        populate: [
          { path: "steps.processId", model: Process },
          { path: "steps.machineId", model: Machine },
          { path: "steps.laborId", model: Labor },
        ],
      })
      .populate({ path: "materials.materialId", model: Material })
      .lean(),
    Demand.find({ userId }).lean(),
    Machine.find({ userId, isActive: { $ne: false } }).lean(),
    Labor.find({ userId, isActive: { $ne: false } }).lean(),
    Material.find({ userId, isActive: { $ne: false } }).lean(),
  ]);

  const demands = flattenDemandDocuments(rawDemands, getId(calendar));

  return {
    calendar,
    products,
    demands,
    machines,
    labors,
    materials,
  };
};

const invalidStatuses = new Set(["capacity_warning", "empty", "error"]);

const isValidResult = (result) => result && !invalidStatuses.has(result.status);

const buildComparison = (results) => {
  const greedy = results.greedy;
  const milp = results.milp;
  const improvement = (milp?.totalProfit || 0) - (greedy?.totalProfit || 0);
  const base = greedy?.totalProfit || 0;
  const ranked = Object.entries(results)
    .filter(([, result]) => result)
    .sort((leftEntry, rightEntry) => {
      const [leftName, left] = leftEntry;
      const [rightName, right] = rightEntry;
      const leftValid = isValidResult(left);
      const rightValid = isValidResult(right);

      if (leftValid !== rightValid) return leftValid ? -1 : 1;
      if (leftName === "milp" && rightName !== "milp" && leftValid) return -1;
      if (rightName === "milp" && leftName !== "milp" && rightValid) return 1;

      return (right?.totalProfit || 0) - (left?.totalProfit || 0);
    });

  return {
    recommended: isValidResult(milp)
      ? "milp"
      : ranked.find(([, result]) => isValidResult(result))?.[0] || "milp",
    improvement,
    improvementPercent: base > 0 ? (improvement / base) * 100 : 0,
    ranked: ranked.map(([algorithm, result]) => ({
      algorithm,
      status: result.status,
      totalProfit: result.totalProfit,
      valid: isValidResult(result),
    })),
  };
};

const toNumber = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getResultQuantities = (result) =>
  Object.fromEntries(
    (result?.plan || []).map((item) => [
      item.productId,
      Math.max(0, Math.floor(toNumber(item.quantity, 0))),
    ])
  );

const getFailedUnitCounts = (failedUnits = []) => {
  const failedKeysByProduct = new Map();

  failedUnits.forEach((unit) => {
    if (!unit.productId) return;

    const key = `${unit.productId}:${unit.unitNo || ""}`;
    const keys = failedKeysByProduct.get(unit.productId) || new Set();

    keys.add(key);
    failedKeysByProduct.set(unit.productId, keys);
  });

  return [...failedKeysByProduct.entries()].map(([productId, keys]) => ({
    productId,
    count: keys.size,
  }));
};

const attachSchedule = (model, result) => {
  const quantities = getResultQuantities(result);
  const algorithm = result.algorithm;
  let currentResult = result;
  let schedule = createSchedule({ model, result: currentResult });
  let adjustedUnits = 0;
  let guard =
    Object.values(quantities).reduce((sum, quantity) => sum + quantity, 0) + 1;

  while (schedule.failedUnits?.length && guard > 0) {
    guard -= 1;

    const failedCounts = getFailedUnitCounts(schedule.failedUnits);
    let changed = false;

    failedCounts.forEach(({ productId, count }) => {
      const currentQuantity = Math.max(0, Math.floor(toNumber(quantities[productId], 0)));
      const nextQuantity = Math.max(0, currentQuantity - count);

      if (nextQuantity !== currentQuantity) {
        quantities[productId] = nextQuantity;
        adjustedUnits += currentQuantity - nextQuantity;
        changed = true;
      }
    });

    if (!changed) break;

    currentResult = buildOptimizationResult({
      model,
      quantities,
      algorithm,
      status: "schedule_adjusted",
    });
    schedule = createSchedule({ model, result: currentResult });
  }

  return {
    ...currentResult,
    schedule,
    scheduleAdjustedUnits: adjustedUnits,
  };
};

const runOptimize = async (req) => {
  await connectMongoDB();

  const params = await getRequestParams(req);
  const data = await getOptimizeData(params);
  const model = createOptimizationModel(data);

  if (params.mode === "schedule") {
    const algorithm = params.algorithm || "milp";
    const baseResult = buildOptimizationResult({
      model,
      quantities: params.quantities || {},
      algorithm,
    });
    const result = attachSchedule(model, baseResult);

    return NextResponse.json({
      ok: true,
      algorithm,
      result,
    });
  }

  const greedy = greedyOptimize(model);
  const soft = softOptimize(model);
  const fastest = fastestOptimize(model);
  const quickest = quickestOptimize(model);
  const milpResult = await milpOptimize(model);
  const milp = params.includeSchedule ? attachSchedule(model, milpResult) : milpResult;
  const comparison = buildComparison({ greedy, soft, fastest, quickest, milp });

  return NextResponse.json({
    ok: true,
    comparison,
    greedy,
    soft,
    fastest,
    quickest,
    milp,
  });
};

export async function GET(req) {
  try {
    return await runOptimize(req);
  } catch (error) {
    console.error("OPTIMIZE GET ERROR:", error);
    return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }
}

export async function POST(req) {
  try {
    return await runOptimize(req);
  } catch (error) {
    console.error("OPTIMIZE POST ERROR:", error);
    return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }
}
