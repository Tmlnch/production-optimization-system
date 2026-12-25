import { connectMongoDB } from "@/lib/mongodb";
import Product from "@/models/product";
import Routing from "@/models/routing";
import Material from "@/models/material";
import Process from "@/models/process";
import Machine from "@/models/machine";
import Labor from "@/models/labor";
import mongoose from "mongoose";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const clampPercent = (value) => Math.min(100, Math.max(0, toNumber(value, 0)));

const validationError = (message) => Object.assign(new Error(message), { status: 400 });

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

  if (usageType === "liquid") {
    return fallbackQuantity;
  }

  if (usageType === "piece") {
    return pieceCount > 0 ? pieceCount : fallbackQuantity;
  }

  return fallbackQuantity;
};

const getEffectiveMaterialQuantity = (material) => {
  const materialDoc = material.materialId?.name ? material.materialId : material.material;
  const usageType = getMaterialUsageType(materialDoc);
  const quantity = toNumber(material.quantity, 0);
  const wasteRate = clampPercent(material.wastePercent) / 100;

  if (usageType === "area") {
    const length = Math.max(0, toNumber(material.lengthM, 0));
    const width = Math.max(0, toNumber(material.widthM, 0));
    const pieceCount = Math.max(0, toNumber(material.pieceCount, 0));
    const dimensionWasteRate = wasteRate / 2;
    const cuttingArea =
      length * (1 + dimensionWasteRate) * width * (1 + dimensionWasteRate) * pieceCount;

    return cuttingArea > 0 ? cuttingArea : quantity * (1 + dimensionWasteRate) ** 2;
  }

  return quantity * (1 + wasteRate);
};

const getStepDuration = (step, quantity = 1) => {
  const duration = toNumber(step.duration, 0);
  const amount = Math.max(1, Math.floor(toNumber(quantity, 1)));

  return duration * amount;
};

const getStepUnitDuration = (step) => {
  return getStepDuration(step, 1);
};

const getRoutingProcessIds = async (routingId) => {
  if (!routingId || !mongoose.Types.ObjectId.isValid(routingId)) return new Set();

  const routing = await Routing.findById(routingId).select("steps.processId").lean();

  return new Set(
    (routing?.steps || [])
      .map((step) => getId(step.processId))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
  );
};

const cleanMaterials = async (materials = [], routingId) => {
  const rows = Array.isArray(materials) ? materials : [];
  const routingProcessIds = await getRoutingProcessIds(routingId);
  const materialIds = rows
    .map((material) => getId(material.materialId))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
  const materialDocs = await Material.find({ _id: { $in: materialIds } }).lean();
  const materialMap = new Map(
    materialDocs.map((material) => [material._id.toString(), material])
  );

  return rows
    .map((material) => {
      const materialId = getId(material.materialId);
      const processId = getId(material.processId);
      const materialDoc = materialMap.get(materialId);
      const quantity = getCalculatedMaterialQuantity(material, materialDoc);

      if (routingProcessIds.size > 0 && !processId) {
        throw validationError("Эд анги бүрт процесс сонгоно");
      }

      if (processId && !routingProcessIds.has(processId)) {
        throw validationError("Эд ангийн процесс сонгосон дамжлагад байхгүй байна");
      }

      return {
        materialId:
          materialId && mongoose.Types.ObjectId.isValid(materialId)
            ? new mongoose.Types.ObjectId(materialId)
            : null,
        processId:
          processId && mongoose.Types.ObjectId.isValid(processId)
            ? new mongoose.Types.ObjectId(processId)
            : null,
        itemName: typeof material.itemName === "string" ? material.itemName.trim() : "",
        lengthM: Math.max(0, toNumber(material.lengthM, 0)),
        widthM: Math.max(0, toNumber(material.widthM, 0)),
        thicknessM: Math.max(0, toNumber(material.thicknessM, 0)),
        pieceCount: Math.max(0, toNumber(material.pieceCount, 0)),
        quantity,
        wastePercent: clampPercent(material.wastePercent),
      };
    })
    .filter((material) => material.materialId && material.quantity > 0);
};

const attachRoutingResources = async (routing) => {
  if (!routing) return null;

  const plainRouting = routing.toObject ? routing.toObject() : routing;
  const processIds = [];
  const machineIds = [];
  const laborIds = [];

  plainRouting.steps?.forEach((step) => {
    const processId = getId(step.processId);
    const machineId = getId(step.machineId);
    const laborId = getId(step.laborId);

    if (mongoose.Types.ObjectId.isValid(processId)) processIds.push(processId);
    if (mongoose.Types.ObjectId.isValid(machineId)) machineIds.push(machineId);
    if (mongoose.Types.ObjectId.isValid(laborId)) laborIds.push(laborId);
  });

  const [processes, machines, labors] = await Promise.all([
    Process.find({ _id: { $in: processIds } }).lean(),
    Machine.find({ _id: { $in: machineIds } }).lean(),
    Labor.find({ _id: { $in: laborIds } }).lean(),
  ]);
  const processMap = new Map(
    processes.map((processItem) => [processItem._id.toString(), processItem])
  );
  const machineMap = new Map(
    machines.map((machine) => [machine._id.toString(), machine])
  );
  const laborMap = new Map(labors.map((labor) => [labor._id.toString(), labor]));

  return {
    ...plainRouting,
    steps: plainRouting.steps?.map((step) => {
      const processId = getId(step.processId);
      const machineId = getId(step.machineId);
      const laborId = getId(step.laborId);

      return {
        ...step,
        processId: step.processId?.name
          ? step.processId
          : processMap.get(processId) || step.processId,
        machineId: step.machineId?.name
          ? step.machineId
          : machineMap.get(machineId) || step.machineId,
        laborId: step.laborId?.name
          ? step.laborId
          : laborMap.get(laborId) || step.laborId,
      };
    }),
  };
};

const attachMaterials = async (materials = []) => {
  const materialIds = materials
    .map((material) => getId(material.materialId))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
  const processIds = materials
    .map((material) => getId(material.processId))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
  const [materialDocs, processDocs] = await Promise.all([
    Material.find({ _id: { $in: materialIds } }).lean(),
    Process.find({ _id: { $in: processIds } }).lean(),
  ]);
  const materialMap = new Map(
    materialDocs.map((material) => [material._id.toString(), material])
  );
  const processMap = new Map(
    processDocs.map((processItem) => [processItem._id.toString(), processItem])
  );

  return materials.map((material) => {
    const materialId = getId(material.materialId);
    const processId = getId(material.processId);

    return {
      ...material,
      materialId: material.materialId?.name
        ? material.materialId
        : materialMap.get(materialId) || material.materialId,
      processId: material.processId?.name
        ? material.processId
        : processMap.get(processId) || material.processId,
    };
  });
};

const getRoutingCost = (routing) =>
  (routing?.steps || []).reduce((sum, step) => {
    const duration = getStepUnitDuration(step);
    const machineCost = ((step.machineId?.costPerHour || 0) / 60) * duration;
    const laborCost = ((step.laborId?.hourlyRate || 0) / 60) * duration;

    return sum + machineCost + laborCost;
  }, 0);

const getMaterialCost = (materials = []) =>
  materials.reduce(
    (sum, material) =>
      sum + (material.materialId?.unitCost || 0) * getEffectiveMaterialQuantity(material),
    0
  );

const calculateCost = async (routingId, materials) => {
  const routing = await attachRoutingResources(
    await Routing.findById(routingId).lean()
  );
  const attachedMaterials = await attachMaterials(materials);

  return getRoutingCost(routing) + getMaterialCost(attachedMaterials);
};

const attachProductDetails = async (product) => {
  const plainProduct = product.toObject ? product.toObject() : product;
  const [routingId, materials] = [plainProduct.routingId, plainProduct.materials || []];
  const routing = await attachRoutingResources(
    routingId?._id || typeof routingId === "string"
      ? await Routing.findById(getId(routingId)).lean()
      : routingId
  );
  const attachedMaterials = await attachMaterials(materials);
  const calculatedCost = getRoutingCost(routing) + getMaterialCost(attachedMaterials);

  return {
    ...plainProduct,
    cost: calculatedCost > 0 ? calculatedCost : toNumber(plainProduct.cost, 0),
    routingId: routing,
    materials: attachedMaterials,
  };
};

/* GET */
export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const products = await Product.find({ userId }).sort({ createdAt: -1 }).lean();
    const data = await Promise.all(products.map(attachProductDetails));

    return Response.json(data || []);
  } catch (error) {
    console.error("GET PRODUCT ERROR:", error);
    return Response.json([], { status: 200 });
  }
}

/* POST */
export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const { userId, name, routingId, materials, price } = body;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    if (!name?.trim()) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    if (!routingId || !mongoose.Types.ObjectId.isValid(routingId)) {
      return Response.json({ message: "Дамжлага сонгоно" }, { status: 400 });
    }

    if (toNumber(price, 0) <= 0) {
      return Response.json({ message: "Үнэ 0-ээс их байна" }, { status: 400 });
    }

    const cleaned = await cleanMaterials(materials, routingId);
    const cost = await calculateCost(routingId, cleaned);

    const product = await Product.create({
      userId: new mongoose.Types.ObjectId(userId),
      name: name.trim(),
      routingId: new mongoose.Types.ObjectId(routingId),
      materials: cleaned,
      cost,
      price: toNumber(price, 0),
    });

    return Response.json(product, { status: 201 });
  } catch (error) {
    console.error("CREATE PRODUCT ERROR:", error);
    return Response.json({ message: error.message }, { status: error.status || 500 });
  }
}

/* DELETE */
export async function DELETE(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ message: "id буруу байна" }, { status: 400 });
    }

    await Product.findByIdAndDelete(id);

    return Response.json({ message: "Deleted" });
  } catch (error) {
    console.error("DELETE PRODUCT ERROR:", error);
    return Response.json({ message: "Устгахад алдаа гарлаа" }, { status: 500 });
  }
}

/* PUT */
export async function PUT(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const { id, name, routingId, materials, price } = body;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ message: "id буруу байна" }, { status: 400 });
    }

    if (!name?.trim()) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    if (!routingId || !mongoose.Types.ObjectId.isValid(routingId)) {
      return Response.json({ message: "Дамжлага сонгоно" }, { status: 400 });
    }

    if (toNumber(price, 0) <= 0) {
      return Response.json({ message: "Үнэ 0-ээс их байна" }, { status: 400 });
    }

    const cleaned = await cleanMaterials(materials, routingId);
    const cost = await calculateCost(routingId, cleaned);

    const updated = await Product.findByIdAndUpdate(
      id,
      {
        name: name.trim(),
        routingId: new mongoose.Types.ObjectId(routingId),
        materials: cleaned,
        cost,
        price: toNumber(price, 0),
      },
      { new: true }
    );

    return Response.json(updated);
  } catch (error) {
    console.error("UPDATE PRODUCT ERROR:", error);
    return Response.json({ message: error.message }, { status: error.status || 500 });
  }
}
