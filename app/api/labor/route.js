import { connectMongoDB } from "@/lib/mongodb";
import Labor from "@/models/labor";
import mongoose from "mongoose";

const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const clamp = (value, min, max = Infinity) =>
  Math.min(max, Math.max(min, value));

const cleanMember = (member = {}, fallbackName = "") => {
  const name =
    typeof member.name === "string" && member.name.trim()
      ? member.name.trim()
      : fallbackName;

  return {
    name,
    availableTime: clamp(
      toNumber(member.availableTime ?? member.hoursPerWorker, 8),
      0,
      24
    ),
    hourlyRate: toNumber(member.hourlyRate, 0),
  };
};

const getTotals = (members = []) =>
  members.reduce(
    (totals, member) => ({
      availableTime:
        totals.availableTime + toNumber(member.availableTime, 0),
      totalHourlyCost:
        totals.totalHourlyCost + toNumber(member.hourlyRate, 0),
      workerCount: totals.workerCount + 1,
    }),
    { availableTime: 0, totalHourlyCost: 0, workerCount: 0 }
  );

const legacyUnset = {
  isActive: "",
  isGroup: "",
  totalHourlyCost: "",
  hoursPerWorker: "",
  workerCount: "",
};

const normalizeLaborTypeValue = (value) => {
  const type = typeof value === "string" ? value.trim().toLowerCase() : "";

  if (["team", "bag", "баг"].includes(type)) return "team";
  if (["worker", "employee", "ajiltan", "ажилтан"].includes(type)) {
    return "worker";
  }

  return "";
};

const getLaborType = (labor = {}) => {
  const normalizedType = normalizeLaborTypeValue(labor.laborType);

  if (normalizedType) return normalizedType;

  const members = Array.isArray(labor.members) ? labor.members : [];
  const firstMember = members[0];
  const hasDifferentMemberName =
    Boolean(firstMember?.name) &&
    Boolean(labor.name) &&
    firstMember.name.trim() !== labor.name.trim();

  return labor.isGroup === true || members.length > 1 || hasDifferentMemberName
    ? "team"
    : "worker";
};

const serializeLabor = (labor = {}) => {
  const item = typeof labor.toObject === "function" ? labor.toObject() : labor;
  const laborType = getLaborType(item);

  return {
    ...item,
    laborType,
  };
};

const cleanLabor = (body = {}) => {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const laborType = normalizeLaborTypeValue(body.laborType) || "worker";
  const members =
    laborType === "team"
      ? (Array.isArray(body.members) ? body.members : [])
          .map((member) => cleanMember(member))
          .filter((member) => member.name)
      : [
          cleanMember(
            {
              name,
              availableTime: body.availableTime ?? body.hoursPerWorker,
              hourlyRate: body.hourlyRate,
            },
            name
          ),
        ];

  const totals = getTotals(members);

  return {
    name,
    laborType,
    members,
    availableTime: totals.availableTime,
    hourlyRate: totals.totalHourlyCost,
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

    const data = await Labor.find({ userId }).sort({ createdAt: -1 }).lean();
    return Response.json(data.map(serializeLabor), { status: 200 });
  } catch (error) {
    console.error("GET LABOR ERROR:", error);
    return Response.json({ message: "Ажиллах хүч авахад алдаа гарлаа" }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();

    if (!body.userId || !mongoose.Types.ObjectId.isValid(body.userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const cleaned = cleanLabor(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    if (cleaned.laborType === "team" && cleaned.members.length === 0) {
      return Response.json({ message: "Багийн бүрэлдэхүүн шаардлагатай" }, { status: 400 });
    }

    const labor = await Labor.create({
      userId: new mongoose.Types.ObjectId(body.userId),
      ...cleaned,
    });

    return Response.json(serializeLabor(labor), { status: 201 });
  } catch (error) {
    console.error("CREATE LABOR ERROR:", error);
    return Response.json({ message: "Ажилтан нэмэхэд алдаа гарлаа" }, { status: 500 });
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

    const cleaned = cleanLabor(body);

    if (!cleaned.name) {
      return Response.json({ message: "Нэр шаардлагатай" }, { status: 400 });
    }

    if (cleaned.laborType === "team" && cleaned.members.length === 0) {
      return Response.json({ message: "Багийн бүрэлдэхүүн шаардлагатай" }, { status: 400 });
    }

    const updated = await Labor.findByIdAndUpdate(
      id,
      { $set: cleaned, $unset: legacyUnset },
      { new: true, runValidators: true, strict: false }
    );

    if (!updated) {
      return Response.json({ message: "Ажилтан олдсонгүй" }, { status: 404 });
    }

    return Response.json(serializeLabor(updated), { status: 200 });
  } catch (error) {
    console.error("UPDATE LABOR ERROR:", error);
    return Response.json({ message: "Ажилтан шинэчлэхэд алдаа гарлаа" }, { status: 500 });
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

    const deleted = await Labor.findByIdAndDelete(id);

    if (!deleted) {
      return Response.json({ message: "Ажилтан олдсонгүй" }, { status: 404 });
    }

    return Response.json({ message: "Ажилтан устгагдлаа" }, { status: 200 });
  } catch (error) {
    console.error("DELETE LABOR ERROR:", error);
    return Response.json({ message: "Ажилтан устгахад алдаа гарлаа" }, { status: 500 });
  }
}
