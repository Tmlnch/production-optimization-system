import { connectMongoDB } from "@/lib/mongodb";
import Material from "@/models/material";
import mongoose from "mongoose";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const usageTypes = new Set(["area", "length", "piece", "liquid", "solid"]);

const getDefaultUnitForUsageType = (usageType) => {
  if (usageType === "area") return "м²";
  if (usageType === "length") return "метр";
  if (usageType === "liquid") return "литр";
  if (usageType === "solid") return "м³";

  return "ш";
};

const getResolvedUsageType = (material = {}) => {
  if (material.usageType === "volume") {
    return material.unit === "м³" ? "solid" : "liquid";
  }

  return usageTypes.has(material.usageType) ? material.usageType : "piece";
};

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

const cleanStockByCalendar = (stockByCalendar, material) => {
  if (!Array.isArray(stockByCalendar)) return [];

  const stockMap = new Map();
  const multiplier = getStockMultiplier(material) || 1;

  stockByCalendar
    .map((item) => {
      const hasInputQuantity =
        item?.inputQuantity !== undefined &&
        item?.inputQuantity !== null &&
        item?.inputQuantity !== "";
      const stock = toNumber(item?.stock, 0);
      const inputQuantity =
        hasInputQuantity
          ? toNumber(item.inputQuantity, 0)
          : multiplier > 0
            ? stock / multiplier
            : stock;

      return {
        calendarId: item?.calendarId?._id || item?.calendarId,
        inputQuantity,
        stock: inputQuantity,
      };
    })
    .filter((item) => mongoose.Types.ObjectId.isValid(item.calendarId))
    .forEach((item) => {
      stockMap.set(String(item.calendarId), item);
    });

  return [...stockMap.values()];
};

const cleanMaterial = (body = {}) => {
  const usageType = getResolvedUsageType(body);
  const materialShape = {
    usageType,
    sheetLengthM: usageType === "area" ? getSheetLengthM(body) : 0,
    sheetWidthM: usageType === "area" ? getSheetWidthM(body) : 0,
    rollLengthM: usageType === "length" ? getRollLengthM(body) : 0,
    packageQuantity:
      usageType === "piece" || usageType === "liquid"
        ? getPackageQuantity(body)
        : 0,
    dimensionLengthM: usageType === "solid" ? getDimensionLengthM(body) : 0,
    dimensionWidthM: usageType === "solid" ? getDimensionWidthM(body) : 0,
    dimensionThicknessM: usageType === "solid" ? getDimensionThicknessM(body) : 0,
  };
  const stockByCalendar = cleanStockByCalendar(body.stockByCalendar, materialShape);
  const stock = stockByCalendar.length
    ? stockByCalendar.reduce((sum, item) => sum + toNumber(item.inputQuantity, 0), 0)
    : toNumber(body.stock, 0);

  return {
    name: typeof body.name === "string" ? body.name.trim() : "",
    unit: getDefaultUnitForUsageType(usageType),
    ...materialShape,
    unitCost: toNumber(body.unitCost, 0),
    stock,
    stockByCalendar,
  };
};

export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const data = await Material.find({ userId }).sort({ createdAt: -1 });
    return Response.json(data, { status: 200 });
  } catch (error) {
    console.error("GET MATERIAL ERROR:", error);
    return Response.json({ message: "Түүхий эд авахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();

    if (!body.userId || !mongoose.Types.ObjectId.isValid(body.userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const cleaned = cleanMaterial(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const material = await Material.create({
      userId: new mongoose.Types.ObjectId(body.userId),
      ...cleaned,
    });

    return Response.json(material, { status: 201 });
  } catch (error) {
    console.error("CREATE MATERIAL ERROR:", error);
    return Response.json({ message: "Түүхий эд нэмэхэд алдаа гарлаа" }, { status: 500 });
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

    const cleaned = cleanMaterial(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const updated = await Material.findByIdAndUpdate(
      id,
      { $set: cleaned },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return Response.json({ message: "Түүхий эд олдсонгүй" }, { status: 404 });
    }

    return Response.json(updated, { status: 200 });
  } catch (error) {
    console.error("UPDATE MATERIAL ERROR:", error);
    return Response.json({ message: "Түүхий эд шинэчлэхэд алдаа гарлаа" }, { status: 500 });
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

    const deleted = await Material.findByIdAndDelete(id);

    if (!deleted) {
      return Response.json({ message: "Түүхий эд олдсонгүй" }, { status: 404 });
    }

    return Response.json({ message: "Түүхий эд устгагдлаа" }, { status: 200 });
  } catch (error) {
    console.error("DELETE MATERIAL ERROR:", error);
    return Response.json({ message: "Түүхий эд устгахад алдаа гарлаа" }, { status: 500 });
  }
}
