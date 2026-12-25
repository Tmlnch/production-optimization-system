import { connectMongoDB } from "@/lib/mongodb";
import ProductionPlan from "@/models/productionPlan";
import mongoose from "mongoose";

const isValidObjectId = (value) => value && mongoose.Types.ObjectId.isValid(value);

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

const cleanArray = (value) => (Array.isArray(value) ? value : []);

const validatePlan = (body = {}) => {
  if (!isValidObjectId(body.userId)) return "userId буруу байна";
  if (!isValidObjectId(body.calendarId)) return "Календарын дугаар буруу байна";
  if (!cleanText(body.name)) return "Төлөвлөгөөний нэр шаардлагатай";
  if (!["greedy", "soft", "fastest", "quickest", "milp"].includes(body.algorithm)) return "Тооцооллын арга буруу байна";

  return "";
};

const cleanPlan = (body = {}) => ({
  userId: new mongoose.Types.ObjectId(body.userId),
  calendarId: new mongoose.Types.ObjectId(body.calendarId),
  calendarName: cleanText(body.calendarName),
  name: cleanText(body.name),
  algorithm: body.algorithm,
  totalRevenue: toNumber(body.totalRevenue, 0),
  totalCost: toNumber(body.totalCost, 0),
  totalProfit: toNumber(body.totalProfit, 0),
  lostProfit: toNumber(body.lostProfit, 0),
  producedUnits: toNumber(body.producedUnits, 0),
  demandedUnits: toNumber(body.demandedUnits, 0),
  bottleneck: body.bottleneck || null,
  status: cleanText(body.status) || "ok",
  capacityWarnings: cleanArray(body.capacityWarnings),
  plan: cleanArray(body.plan),
  unmet: cleanArray(body.unmet),
  resourceUsage: cleanArray(body.resourceUsage),
  cuttingReport: body.cuttingReport || null,
  schedule: body.schedule || null,
});

export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const calendarId = searchParams.get("calendarId");

    if (!isValidObjectId(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const filter = { userId };

    if (calendarId && isValidObjectId(calendarId)) {
      filter.calendarId = calendarId;
    }

    const plans = await ProductionPlan.find(filter)
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return Response.json(plans, { status: 200 });
  } catch (error) {
    console.error("GET PRODUCTION PLAN ERROR:", error);
    return Response.json({ message: "Төлөвлөгөө авахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const error = validatePlan(body);

    if (error) {
      return Response.json({ message: error }, { status: 400 });
    }

    const plan = await ProductionPlan.create(cleanPlan(body));

    return Response.json(plan, { status: 201 });
  } catch (error) {
    console.error("CREATE PRODUCTION PLAN ERROR:", error);
    return Response.json({ message: "Төлөвлөгөө хадгалахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const userId = searchParams.get("userId");

    if (!isValidObjectId(id) || !isValidObjectId(userId)) {
      return Response.json({ message: "id эсвэл userId буруу байна" }, { status: 400 });
    }

    const deleted = await ProductionPlan.findOneAndDelete({ _id: id, userId });

    if (!deleted) {
      return Response.json({ message: "Төлөвлөгөө олдсонгүй" }, { status: 404 });
    }

    return Response.json({ message: "Deleted" }, { status: 200 });
  } catch (error) {
    console.error("DELETE PRODUCTION PLAN ERROR:", error);
    return Response.json({ message: "Төлөвлөгөө устгахад алдаа гарлаа" }, { status: 500 });
  }
}
