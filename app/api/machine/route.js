import { connectMongoDB } from "@/lib/mongodb";
import Machine from "@/models/machine";
import mongoose from "mongoose";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const calculateCostPerHour = (body = {}) => {
  if (body.advancedCost !== true) {
    return toNumber(body.costPerHour, 0);
  }

  const lifetimeHours = toNumber(body.lifetimeHours, 0);
  const ownershipCost =
    lifetimeHours > 0
      ? (toNumber(body.equipmentPrice, 0) + toNumber(body.maintenanceCost, 0)) /
        lifetimeHours
      : 0;
  const electricityCost =
    toNumber(body.powerKw, 0) * toNumber(body.electricityPrice, 0);

  return Number((ownershipCost + electricityCost).toFixed(2));
};

const cleanPositiveInteger = (value, fallback = 1) =>
  Math.max(1, Math.floor(toNumber(value, fallback)));

const cleanMachine = (body = {}) => ({
  name: typeof body.name === "string" ? body.name.trim() : "",
  availableTime: toNumber(body.availableTime, 8),
  parallelUnits: cleanPositiveInteger(body.parallelUnits, 1),
  costPerHour: calculateCostPerHour(body),
  advancedCost: body.advancedCost === true,
  equipmentPrice: toNumber(body.equipmentPrice, 0),
  electricityPrice: toNumber(body.electricityPrice, 0),
  powerKw: toNumber(body.powerKw, 0),
  maintenanceCost: toNumber(body.maintenanceCost, 0),
  lifetimeHours: toNumber(body.lifetimeHours, 0),
});

export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const data = await Machine.find({ userId }).sort({ createdAt: -1 });
    return Response.json(data, { status: 200 });
  } catch (error) {
    console.error("GET MACHINE ERROR:", error);
    return Response.json({ message: "Төхөөрөмж авахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();

    if (!body.userId || !mongoose.Types.ObjectId.isValid(body.userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const cleaned = cleanMachine(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const machine = await Machine.create({
      userId: new mongoose.Types.ObjectId(body.userId),
      ...cleaned,
    });

    return Response.json(machine, { status: 201 });
  } catch (error) {
    console.error("CREATE MACHINE ERROR:", error);
    return Response.json({ message: "Төхөөрөмж нэмэхэд алдаа гарлаа" }, { status: 500 });
  }
}

export async function PUT(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const id = body.id || body._id;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ message: "id буруу байна" }, { status: 400 });
    }

    const cleaned = cleanMachine(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const updated = await Machine.findByIdAndUpdate(
      id,
      { $set: cleaned },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return Response.json({ message: "Төхөөрөмж олдсонгүй" }, { status: 404 });
    }

    return Response.json(updated, { status: 200 });
  } catch (error) {
    console.error("UPDATE MACHINE ERROR:", error);
    return Response.json({ message: "Төхөөрөмж шинэчлэхэд алдаа гарлаа" }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ message: "id буруу байна" }, { status: 400 });
    }

    const deleted = await Machine.findByIdAndDelete(id);

    if (!deleted) {
      return Response.json({ message: "Төхөөрөмж олдсонгүй" }, { status: 404 });
    }

    return Response.json({ message: "Төхөөрөмж устгагдлаа" }, { status: 200 });
  } catch (error) {
    console.error("DELETE MACHINE ERROR:", error);
    return Response.json({ message: "Төхөөрөмж устгахад алдаа гарлаа" }, { status: 500 });
  }
}
