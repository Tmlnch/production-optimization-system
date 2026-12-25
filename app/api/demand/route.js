import mongoose from "mongoose";

import { connectMongoDB } from "@/lib/mongodb";
import { getId, groupDemandDocuments, toNumber } from "@/lib/demandUtils";
import Demand from "@/models/demand";
import "@/models/calendar";
import "@/models/product";

const isValidObjectId = (value) => value && mongoose.Types.ObjectId.isValid(value);

const getDemandRowsFromBody = (body = {}) => {
  if (Array.isArray(body.demandByCalendar)) return body.demandByCalendar;
  if (Array.isArray(body.demands)) return body.demands;

  if (body.calendarId) {
    return [
      {
        calendarId: body.calendarId,
        quantity: body.quantity,
      },
    ];
  }

  return [];
};

const cleanDemandRows = (rows = []) =>
  rows.map((row) => ({
    calendarId: new mongoose.Types.ObjectId(row.calendarId),
    quantity: toNumber(row.quantity, 0),
  }));

const cleanDemand = (body = {}) => ({
  userId: new mongoose.Types.ObjectId(body.userId),
  productId: new mongoose.Types.ObjectId(body.productId),
  demandByCalendar: cleanDemandRows(getDemandRowsFromBody(body)),
});

const validateDemandRows = (rows = []) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return "Календарийн эрэлт дор хаяж нэг байна";
  }

  const calendarIds = new Set();

  for (const [index, row] of rows.entries()) {
    if (!isValidObjectId(row.calendarId)) {
      return `${index + 1}-р календар буруу байна`;
    }

    const calendarId = getId(row.calendarId);

    if (calendarIds.has(calendarId)) {
      return "Нэг календарийг давхар оруулахгүй";
    }

    calendarIds.add(calendarId);

    if (toNumber(row.quantity, 0) <= 0) {
      return `${index + 1}-р календарийн эрэлт 0-ээс их байна`;
    }
  }

  return "";
};

const validateDemand = (body = {}, requireId = false) => {
  if (requireId && body.id && !isValidObjectId(body.id)) {
    return "id буруу байна";
  }

  if (!isValidObjectId(body.userId)) {
    return "userId буруу байна";
  }

  if (!isValidObjectId(body.productId)) {
    return "Бүтээгдэхүүн сонгоно";
  }

  return validateDemandRows(getDemandRowsFromBody(body));
};

const getDemandResponse = (demandDocs = [], calendarId = "") =>
  groupDemandDocuments(demandDocs)
    .map((group) => ({
      ...group,
      demandByCalendar: (group.demandByCalendar || []).filter(
        (row) => !calendarId || getId(row.calendarId) === calendarId
      ),
    }))
    .filter((group) => group.demandByCalendar.length > 0)
    .map((group) => {
      const totalQuantity = group.demandByCalendar.reduce(
        (sum, row) => sum + toNumber(row.quantity, 0),
        0
      );

      return {
        ...group,
        totalQuantity,
        averageQuantity:
          group.demandByCalendar.length > 0
            ? totalQuantity / group.demandByCalendar.length
            : 0,
      };
    });

const populateDemand = (query) =>
  query.populate("productId").populate("demandByCalendar.calendarId");

/* ================= GET ================= */
export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const productId = searchParams.get("productId");
    const calendarId = searchParams.get("calendarId");
    const id = searchParams.get("id");

    if (!isValidObjectId(userId)) {
      return Response.json({ message: "userId буруу байна" }, { status: 400 });
    }

    const filter = { userId };

    if (isValidObjectId(id)) {
      filter._id = id;
    }

    if (productId && isValidObjectId(productId)) {
      filter.productId = productId;
    }

    const demandDocs = await populateDemand(
      Demand.find(filter).sort({ createdAt: -1 })
    ).lean();

    return Response.json(
      getDemandResponse(demandDocs, isValidObjectId(calendarId) ? calendarId : ""),
      { status: 200 }
    );
  } catch (error) {
    console.error("GET DEMAND ERROR:", error);
    return Response.json({ message: "Эрэлт авахад алдаа гарлаа" }, { status: 500 });
  }
}

/* ================= POST ================= */
export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const error = validateDemand(body);

    if (error) {
      return Response.json({ message: error }, { status: 400 });
    }

    const exists = await Demand.findOne({
      userId: body.userId,
      productId: body.productId,
    }).lean();

    if (exists) {
      return Response.json(
        { message: "Энэ бүтээгдэхүүний эрэлт бүртгэлтэй байна" },
        { status: 409 }
      );
    }

    const created = await Demand.create(cleanDemand(body));
    const populated = await populateDemand(Demand.findById(created._id)).lean();

    return Response.json(getDemandResponse([populated])[0], { status: 201 });
  } catch (error) {
    console.error("CREATE DEMAND ERROR:", error);
    return Response.json({ message: "Эрэлт нэмэхэд алдаа гарлаа" }, { status: 500 });
  }
}

/* ================= PUT ================= */
export async function PUT(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const error = validateDemand(body, true);

    if (error) {
      return Response.json({ message: error }, { status: 400 });
    }

    const query = isValidObjectId(body.id)
      ? { _id: body.id, userId: body.userId }
      : { userId: body.userId, productId: body.productId };

    const updated = await Demand.findOneAndUpdate(
      query,
      { $set: cleanDemand(body) },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return Response.json({ message: "Эрэлт олдсонгүй" }, { status: 404 });
    }

    const populated = await populateDemand(Demand.findById(updated._id)).lean();

    return Response.json(getDemandResponse([populated])[0], { status: 200 });
  } catch (error) {
    console.error("UPDATE DEMAND ERROR:", error);
    return Response.json({ message: "Эрэлт шинэчлэхэд алдаа гарлаа" }, { status: 500 });
  }
}

/* ================= DELETE ================= */
export async function DELETE(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const userId = searchParams.get("userId");
    const productId = searchParams.get("productId");
    const calendarDemandId = searchParams.get("calendarDemandId");
    const calendarId = searchParams.get("calendarId");

    const query = {};

    if (isValidObjectId(id)) {
      query._id = id;
    } else if (isValidObjectId(userId) && isValidObjectId(productId)) {
      query.userId = userId;
      query.productId = productId;
    } else {
      return Response.json({ message: "id буруу байна" }, { status: 400 });
    }

    const demand = await Demand.findOne(query);

    if (!demand) {
      return Response.json({ message: "Эрэлт олдсонгүй" }, { status: 404 });
    }

    if (calendarDemandId || calendarId) {
      const nextRows = (demand.demandByCalendar || []).filter((row) => {
        if (calendarDemandId) {
          return getId(row._id) !== calendarDemandId;
        }

        return getId(row.calendarId) !== calendarId;
      });

      if (nextRows.length === demand.demandByCalendar.length) {
        return Response.json({ message: "Календарийн эрэлт олдсонгүй" }, { status: 404 });
      }

      if (nextRows.length === 0) {
        await demand.deleteOne();
        return Response.json({ message: "Deleted" }, { status: 200 });
      }

      demand.demandByCalendar = nextRows;
      await demand.save();

      const populated = await populateDemand(Demand.findById(demand._id)).lean();
      return Response.json(getDemandResponse([populated])[0], { status: 200 });
    }

    await demand.deleteOne();
    return Response.json({ message: "Deleted" }, { status: 200 });
  } catch (error) {
    console.error("DELETE DEMAND ERROR:", error);
    return Response.json({ message: "Эрэлт устгахад алдаа гарлаа" }, { status: 500 });
  }
}
