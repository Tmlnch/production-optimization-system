import { connectMongoDB } from "@/lib/mongodb";
import Routing from "@/models/routing";
import Process from "@/models/process";
import Machine from "@/models/machine";
import Labor from "@/models/labor";
import mongoose from "mongoose";

/* ================= HELPER ================= */
const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const cleanSteps = (steps = []) => {
  return steps.map((step, index) => ({
    order: index + 1,
    processId:
      step.processId && mongoose.Types.ObjectId.isValid(step.processId)
        ? new mongoose.Types.ObjectId(step.processId)
        : undefined,
    processName: step.processName || "",
    setupTime: Math.max(0, toNumber(step.setupTime, 0)),
    duration: toNumber(step.duration, 0),

    machineId:
      step.machineId && mongoose.Types.ObjectId.isValid(step.machineId)
        ? new mongoose.Types.ObjectId(step.machineId)
        : undefined,

    laborId:
      step.laborId && mongoose.Types.ObjectId.isValid(step.laborId)
        ? new mongoose.Types.ObjectId(step.laborId)
        : undefined,
  }));
};

const attachStepResources = async (routings) => {
  const routingList = Array.isArray(routings) ? routings : [routings];
  const processIds = [];
  const machineIds = [];
  const laborIds = [];

  routingList.forEach((routing) => {
    routing.steps?.forEach((step) => {
      const processId = step.processId?._id || step.processId;
      const machineId = step.machineId?._id || step.machineId;
      const laborId = step.laborId?._id || step.laborId;

      if (processId && mongoose.Types.ObjectId.isValid(processId)) {
        processIds.push(processId);
      }

      if (machineId && mongoose.Types.ObjectId.isValid(machineId)) {
        machineIds.push(machineId);
      }

      if (laborId && mongoose.Types.ObjectId.isValid(laborId)) {
        laborIds.push(laborId);
      }
    });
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

  const normalized = routingList.map((routing) => {
    const plainRouting = routing.toObject ? routing.toObject() : routing;

    return {
      ...plainRouting,
      steps: plainRouting.steps?.map((step) => {
        const processId = step.processId?._id || step.processId;
        const machineId = step.machineId?._id || step.machineId;
        const laborId = step.laborId?._id || step.laborId;

        return {
          ...step,
          processId:
            step.processId?.name ||
            !processId ||
            !processMap.has(processId.toString())
              ? step.processId
              : processMap.get(processId.toString()),
          machineId:
            step.machineId?.name ||
            !machineId ||
            !machineMap.has(machineId.toString())
              ? step.machineId
              : machineMap.get(machineId.toString()),
          laborId:
            step.laborId?.name ||
            !laborId ||
            !laborMap.has(laborId.toString())
              ? step.laborId
              : laborMap.get(laborId.toString()),
        };
      }),
    };
  });

  return Array.isArray(routings) ? normalized : normalized[0];
};

/* ================= GET ================= */
export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");

    if (!userId) {
      return Response.json(
        { message: "userId шаардлагатай" },
        { status: 400 }
      );
    }

    const data = await Routing.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return Response.json(await attachStepResources(data), { status: 200 });

  } catch (error) {
    console.error("GET ROUTING ERROR:", error);
    return Response.json(
      { message: "Routing авахад алдаа гарлаа" },
      { status: 500 }
    );
  }
}

/* ================= POST ================= */
export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const { userId, name, steps } = body;

    if (!userId || !name) {
      return Response.json(
        { message: "userId болон name шаардлагатай" },
        { status: 400 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json(
        { message: "userId буруу байна" },
        { status: 400 }
      );
    }

    const cleaned = cleanSteps(steps);

    /* validation */
    for (const step of cleaned) {
      if (!step.machineId && !step.laborId) {
        return Response.json(
          { message: "Step бүрт machine эсвэл labor сонгоно" },
          { status: 400 }
        );
      }
    }

    const routing = await Routing.create({
      userId: new mongoose.Types.ObjectId(userId),
      name,
      steps: cleaned,
    });

    return Response.json(routing, { status: 201 });

  } catch (error) {
    console.error("CREATE ROUTING ERROR:", error);

    return Response.json(
      { message: error.message },
      { status: 500 }
    );
  }
}

/* ================= PUT ================= */
export async function PUT(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const { id, name, steps } = body;

    if (!id) {
      return Response.json(
        { message: "id шаардлагатай" },
        { status: 400 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json(
        { message: "id буруу байна" },
        { status: 400 }
      );
    }

    const cleaned = cleanSteps(steps);

    const updated = await Routing.findByIdAndUpdate(
      id,
      {
        name,
        steps: cleaned,
      },
      { new: true }
    );

    if (!updated) {
      return Response.json(
        { message: "Routing олдсонгүй" },
        { status: 404 }
      );
    }

    return Response.json(updated, { status: 200 });

  } catch (error) {
    console.error("UPDATE ROUTING ERROR:", error);

    return Response.json(
      { message: error.message },
      { status: 500 }
    );
  }
}

/* ================= DELETE ================= */
export async function DELETE(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return Response.json(
        { message: "id шаардлагатай" },
        { status: 400 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json(
        { message: "id буруу байна" },
        { status: 400 }
      );
    }

    await Routing.findByIdAndDelete(id);

    return Response.json(
      { message: "Routing устгагдлаа" },
      { status: 200 }
    );

  } catch (error) {
    console.error("DELETE ROUTING ERROR:", error);

    return Response.json(
      { message: "Устгахад алдаа гарлаа" },
      { status: 500 }
    );
  }
}
