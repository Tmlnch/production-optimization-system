import { connectMongoDB } from "@/lib/mongodb";
import Process from "@/models/process";
import Machine from "@/models/machine";
import Labor from "@/models/labor";
import mongoose from "mongoose";

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

const cleanObjectId = (value) =>
  value && mongoose.Types.ObjectId.isValid(value)
    ? new mongoose.Types.ObjectId(value)
    : undefined;

const cleanProcess = (body = {}) => ({
  name: cleanText(body.name),
  defaultMachineId: cleanObjectId(body.defaultMachineId) || null,
  defaultLaborId: cleanObjectId(body.defaultLaborId) || null,
});

const attachDefaultResources = async (processes) => {
  const processList = Array.isArray(processes) ? processes : [processes];
  const machineIds = [];
  const laborIds = [];

  processList.forEach((item) => {
    const machineId = item?.defaultMachineId?._id || item?.defaultMachineId;
    const laborId = item?.defaultLaborId?._id || item?.defaultLaborId;

    if (machineId && mongoose.Types.ObjectId.isValid(machineId)) {
      machineIds.push(machineId);
    }

    if (laborId && mongoose.Types.ObjectId.isValid(laborId)) {
      laborIds.push(laborId);
    }
  });

  const [machines, labors] = await Promise.all([
    Machine.find({ _id: { $in: machineIds } }).lean(),
    Labor.find({ _id: { $in: laborIds } }).lean(),
  ]);
  const machineMap = new Map(
    machines.map((machine) => [machine._id.toString(), machine])
  );
  const laborMap = new Map(labors.map((labor) => [labor._id.toString(), labor]));

  const normalized = processList.map((item) => {
    const plainItem = item.toObject ? item.toObject() : item;
    const machineId = plainItem.defaultMachineId?._id || plainItem.defaultMachineId;
    const laborId = plainItem.defaultLaborId?._id || plainItem.defaultLaborId;

    return {
      ...plainItem,
      defaultMachineId:
        plainItem.defaultMachineId?.name ||
        !machineId ||
        !machineMap.has(machineId.toString())
          ? plainItem.defaultMachineId
          : machineMap.get(machineId.toString()),
      defaultLaborId:
        plainItem.defaultLaborId?.name ||
        !laborId ||
        !laborMap.has(laborId.toString())
          ? plainItem.defaultLaborId
          : laborMap.get(laborId.toString()),
    };
  });

  return Array.isArray(processes) ? normalized : normalized[0];
};

export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const data = await Process.find({ userId }).sort({ createdAt: -1 }).lean();
    return Response.json(await attachDefaultResources(data), { status: 200 });
  } catch (error) {
    console.error("GET PROCESS ERROR:", error);
    return Response.json({ message: "Процесс авахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();

    if (!body.userId || !mongoose.Types.ObjectId.isValid(body.userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const cleaned = cleanProcess(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const item = await Process.create({
      userId: new mongoose.Types.ObjectId(body.userId),
      ...cleaned,
    });

    return Response.json(item, { status: 201 });
  } catch (error) {
    console.error("CREATE PROCESS ERROR:", error);
    return Response.json({ message: "Процесс нэмэхэд алдаа гарлаа" }, { status: 500 });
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

    const cleaned = cleanProcess(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    const updated = await Process.findByIdAndUpdate(
      id,
      { $set: cleaned },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return Response.json({ message: "Процесс олдсонгүй" }, { status: 404 });
    }

    return Response.json(updated, { status: 200 });
  } catch (error) {
    console.error("UPDATE PROCESS ERROR:", error);
    return Response.json({ message: "Процесс шинэчлэхэд алдаа гарлаа" }, { status: 500 });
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

    const deleted = await Process.findByIdAndDelete(id);

    if (!deleted) {
      return Response.json({ message: "Процесс олдсонгүй" }, { status: 404 });
    }

    return Response.json({ message: "Процесс устгагдлаа" }, { status: 200 });
  } catch (error) {
    console.error("DELETE PROCESS ERROR:", error);
    return Response.json({ message: "Процесс устгахад алдаа гарлаа" }, { status: 500 });
  }
}
