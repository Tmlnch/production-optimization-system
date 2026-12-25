import { connectMongoDB } from "@/lib/mongodb";
import Calendar from "@/models/calendar";
import Machine from "@/models/machine";
import Labor from "@/models/labor";
import Material from "@/models/material";
import Process from "@/models/process";
import Routing from "@/models/routing";
import Product from "@/models/product";
import Demand from "@/models/demand";
import ProductionPlan from "@/models/productionPlan";
import mongoose from "mongoose";
import {
  flattenDemandDocuments,
  getDemandRowCount,
  groupDemandDocuments,
} from "@/lib/demandUtils";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const getBestProduct = (products = []) => {
  let bestProduct = null;

  products.forEach((product) => {
    const profit = toNumber(product.price, 0) - toNumber(product.cost, 0);

    if (!bestProduct || profit > bestProduct.profit) {
      bestProduct = {
        id: getId(product),
        name: product.name,
        profit,
        price: toNumber(product.price, 0),
        cost: toNumber(product.cost, 0),
      };
    }
  });

  return bestProduct;
};

const getTopDemand = (demands = []) => {
  const demandMap = new Map();

  demands.forEach((demand) => {
    const productId = getId(demand.productId);
    if (!productId) return;

    const existing = demandMap.get(productId) || {
      productId,
      productName: demand.productId?.name || "Бүтээгдэхүүн",
      quantity: 0,
    };

    existing.quantity += toNumber(demand.quantity, 0);
    demandMap.set(productId, existing);
  });

  return [...demandMap.values()].sort((a, b) => b.quantity - a.quantity)[0] || null;
};

const getDataHealth = ({
  calendars,
  machines,
  labors,
  materials,
  processes,
  routings,
  products,
  demandGroups,
  demandRows,
}) => {
  const checks = [
    { label: "Календарь", count: calendars.length, path: "/pages/calendar" },
    { label: "Төхөөрөмж", count: machines.length, path: "/pages/machine" },
    { label: "Ажиллах хүч", count: labors.length, path: "/pages/labor" },
    { label: "Түүхий эд", count: materials.length, path: "/pages/material" },
    { label: "Процесс", count: processes.length, path: "/pages/process" },
    { label: "Дамжлага", count: routings.length, path: "/pages/routing" },
    { label: "Бүтээгдэхүүн", count: products.length, path: "/pages/product" },
    { label: "Эрэлт", count: demandGroups, path: "/pages/demand" },
  ];

  return checks.map((item) => ({
    ...item,
    status: item.count > 0 ? "ok" : "missing",
    message:
      item.label === "Эрэлт" && demandRows > 0
        ? `${item.count} бүтээгдэхүүн, ${demandRows} календар мөр`
        : item.count > 0
          ? `${item.count} бичлэг`
          : "Өгөгдөл оруулаагүй",
  }));
};

const getResourceUsage = (latestPlan) => {
  if (!latestPlan?.resourceUsage?.length) return [];

  return [...latestPlan.resourceUsage]
    .sort((a, b) => toNumber(b.percent, 0) - toNumber(a.percent, 0))
    .slice(0, 6);
};

export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const [
      calendars,
      machines,
      labors,
      materials,
      processes,
      routings,
      products,
      rawDemands,
      savedPlans,
    ] = await Promise.all([
      Calendar.find({ userId }).sort({ createdAt: -1 }).lean(),
      Machine.find({ userId, isActive: { $ne: false } }).lean(),
      Labor.find({ userId, isActive: { $ne: false } }).lean(),
      Material.find({ userId, isActive: { $ne: false } }).lean(),
      Process.find({ userId }).lean(),
      Routing.find({ userId }).lean(),
      Product.find({ userId }).lean(),
      Demand.find({ userId })
        .populate("productId")
        .populate("demandByCalendar.calendarId")
        .lean(),
      ProductionPlan.find({ userId }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

    const demands = flattenDemandDocuments(rawDemands);
    const demandRows = getDemandRowCount(rawDemands);
    const demandGroups = groupDemandDocuments(rawDemands).length;

    const latestPlan = savedPlans[0] || null;
    const totalDemand = demands.reduce(
      (sum, demand) => sum + toNumber(demand.quantity, 0),
      0
    );
    const totalProductCost = products.reduce(
      (sum, product) => sum + toNumber(product.cost, 0),
      0
    );
    const totalProductRevenue = products.reduce(
      (sum, product) => sum + toNumber(product.price, 0),
      0
    );

    return Response.json({
      summary: {
        calendars: calendars.length,
        machines: machines.length,
        labors: labors.length,
        materials: materials.length,
        processes: processes.length,
        routings: routings.length,
        products: products.length,
        demands: demandRows,
        savedPlans: savedPlans.length,
        totalDemand,
      },
      productStats: {
        totalCost: totalProductCost,
        totalRevenue: totalProductRevenue,
        totalProfit: totalProductRevenue - totalProductCost,
        bestProduct: getBestProduct(products),
      },
      demandStats: {
        totalDemand,
        topDemand: getTopDemand(demands),
      },
      latestPlan,
      savedPlans,
      resourceUsage: getResourceUsage(latestPlan),
      dataHealth: getDataHealth({
        calendars,
        machines,
        labors,
        materials,
        processes,
        routings,
        products,
        demandGroups,
        demandRows,
      }),
    });
  } catch (error) {
    console.error("DASHBOARD ERROR:", error);

    return Response.json(
      { message: "Хяналтын самбар авахад алдаа гарлаа" },
      { status: 500 }
    );
  }
}
