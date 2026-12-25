import { connectMongoDB } from "@/lib/mongodb";
import Calendar from "@/models/calendar";
import mongoose from "mongoose";

const defaultWeekendDays = [0, 6];

const toNumber = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
};

const padDatePart = (value) => String(value).padStart(2, "0");

const formatDate = (date) => [
  date.getFullYear(),
  padDatePart(date.getMonth() + 1),
  padDatePart(date.getDate()),
].join("-");

const parseDateString = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
};

const isValidDateString = (value) => {
  if (!value || typeof value !== "string") return false;
  return parseDateString(value) !== null;
};

const cleanWeekendDays = (weekendDays) => {
  if (!Array.isArray(weekendDays)) return defaultWeekendDays;

  return [...new Set(weekendDays.map(Number))]
    .filter((day) => Number.isInteger(day) && [0, 6].includes(day))
    .sort((a, b) => a - b);
};

const cleanCustomHolidays = (customHolidays) => {
  if (!Array.isArray(customHolidays)) return [];

  return [...new Set(customHolidays.map(cleanText))]
    .filter((date) => date && isValidDateString(date))
    .sort();
};

const calculateWorkingDays = (
  startDateValue,
  endDateValue,
  weekendDays = defaultWeekendDays,
  customHolidays = []
) => {
  if (!isValidDateString(startDateValue) || !isValidDateString(endDateValue)) {
    return 0;
  }

  const startDate = parseDateString(startDateValue);
  const endDate = parseDateString(endDateValue);
  const restDays = new Set(cleanWeekendDays(weekendDays));
  const customHolidaySet = new Set(cleanCustomHolidays(customHolidays));

  if (startDate > endDate) return 0;

  let count = 0;
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    const day = cursor.getDay();
    const dateKey = formatDate(cursor);

    if (!restDays.has(day) && !customHolidaySet.has(dateKey)) {
      count += 1;
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return Math.max(0, count);
};

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

const isValidTimeString = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");

const cleanShiftStartTime = (value) => {
  const time = cleanText(value);
  return isValidTimeString(time) ? time : "09:00";
};

const parseTimeToMinutes = (value, fallback = "09:00") => {
  const time = isValidTimeString(value) ? value : fallback;
  const [hour, minute] = time.split(":").map(Number);

  return hour * 60 + minute;
};

const formatTimeFromMinutes = (value) => {
  const minutes = ((Math.floor(toNumber(value, 0)) % 1440) + 1440) % 1440;
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

const cleanBreakStartTime = (value) => {
  const time = cleanText(value);
  return isValidTimeString(time) ? time : "13:00";
};

const cleanBreakDurationMinutes = (value) =>
  Math.min(240, Math.max(0, Math.floor(toNumber(value, 60))));

const getDefaultShiftBreakStartTime = (body = {}, shiftIndex = 0) => {
  const shiftStart = parseTimeToMinutes(cleanShiftStartTime(body.shiftStartTime), "09:00");
  const shiftHours = Math.max(1, toNumber(body.shiftHours, 8));
  const breakAfterMinutes = cleanBreakAfterMinutes(body);

  return formatTimeFromMinutes(
    shiftStart + shiftIndex * shiftHours * 60 + breakAfterMinutes
  );
};

const cleanShiftBreaks = (body = {}) => {
  const shiftCount = Math.min(
    4,
    Math.max(1, Math.floor(toNumber(body.shiftCount, 1)))
  );
  const rows = Array.isArray(body.shiftBreaks) ? body.shiftBreaks : [];

  return Array.from({ length: shiftCount }, (_, index) => {
    const row = rows[index];
    const rawStartTime = typeof row === "string" ? row : row?.startTime;
    const startTime = cleanText(rawStartTime);

    return {
      startTime: isValidTimeString(startTime)
        ? startTime
        : getDefaultShiftBreakStartTime(body, index),
    };
  });
};

const alignTimeToShift = (timeValue, shiftStartMinutes) => {
  let minutes = parseTimeToMinutes(timeValue, "00:00");

  while (minutes < shiftStartMinutes) {
    minutes += 1440;
  }

  return minutes;
};

const cleanBreakAfterMinutes = (body = {}) => {
  if (
    body.breakAfterMinutes !== undefined &&
    body.breakAfterMinutes !== null &&
    body.breakAfterMinutes !== ""
  ) {
    return Math.min(720, Math.max(0, Math.floor(toNumber(body.breakAfterMinutes, 240))));
  }

  if (body.breakStartTime) {
    const shiftStart = parseTimeToMinutes(cleanShiftStartTime(body.shiftStartTime), "09:00");
    const breakStart = parseTimeToMinutes(cleanBreakStartTime(body.breakStartTime), "13:00");
    const offset = breakStart >= shiftStart
      ? breakStart - shiftStart
      : breakStart + 1440 - shiftStart;

    return Math.min(720, Math.max(0, offset));
  }

  return 240;
};

const cleanCalendar = (body = {}) => {
  const startDate = cleanText(body.startDate);
  const endDate = cleanText(body.endDate);
  const weekendDays = cleanWeekendDays(body.weekendDays);
  const customHolidays = cleanCustomHolidays(body.customHolidays);
  const shiftBreaks = cleanShiftBreaks(body);

  return {
    userId: new mongoose.Types.ObjectId(body.userId),
    name: cleanText(body.name),
    startDate,
    endDate,
    shiftHours: toNumber(body.shiftHours, 8),
    shiftCount: toNumber(body.shiftCount, 1),
    shiftStartTime: cleanShiftStartTime(body.shiftStartTime),
    breakStartTime: shiftBreaks[0]?.startTime || cleanBreakStartTime(body.breakStartTime),
    breakAfterMinutes: cleanBreakAfterMinutes(body),
    shiftBreaks,
    breakDurationMinutes: cleanBreakDurationMinutes(body.breakDurationMinutes),
    workingDays: calculateWorkingDays(
      startDate,
      endDate,
      weekendDays,
      customHolidays
    ),
    weekendDays,
    customHolidays,
    customHolidayCount: customHolidays.length,
  };
};

const validateCalendar = (body = {}) => {
  const name = cleanText(body.name);
  const startDate = cleanText(body.startDate);
  const endDate = cleanText(body.endDate);
  const shiftHours = toNumber(body.shiftHours, 8);
  const shiftCount = toNumber(body.shiftCount, 1);
  const shiftStartTime = cleanText(body.shiftStartTime || "09:00");
  const breakStartTime = cleanText(body.breakStartTime || "13:00");
  const breakAfterMinutes = toNumber(
    body.breakAfterMinutes,
    cleanBreakAfterMinutes(body)
  );
  const breakDurationMinutes = toNumber(body.breakDurationMinutes, 60);
  const shiftBreaks = cleanShiftBreaks(body);

  if (!body.userId || !name || !startDate || !endDate) {
    return "userId, name, startDate, endDate шаардлагатай";
  }

  if (!mongoose.Types.ObjectId.isValid(body.userId)) {
    return "userId буруу байна";
  }

  if (!Number.isFinite(shiftHours) || !Number.isFinite(shiftCount)) {
    return "Тоон талбарууд зөв байх шаардлагатай";
  }

  if (shiftHours < 1 || shiftHours > 12) {
    return "Цаг/ээлж 1-12 хооронд байна";
  }

  if (shiftCount < 1 || shiftCount > 4) {
    return "Ээлж тоо 1-4 хооронд байна";
  }

  if (shiftHours * shiftCount > 24) {
    return "Цаг/ээлж × ээлж тоо 24 цагаас ихгүй байна";
  }

  if (!isValidTimeString(shiftStartTime)) {
    return "Ээлж эхлэх цаг HH:mm форматтай байна";
  }

  if (!Number.isFinite(breakAfterMinutes) || breakAfterMinutes < 0 || breakAfterMinutes > 720) {
    return "Цайны эхлэх хугацаа 0-720 минутын хооронд байна";
  }

  if (!Number.isFinite(breakDurationMinutes) || breakDurationMinutes < 0 || breakDurationMinutes > 240) {
    return "Цайны цагийн үргэлжлэх хугацаа 0-240 минутын хооронд байна";
  }

  if (body.breakStartTime && breakDurationMinutes > 0 && !isValidTimeString(breakStartTime)) {
    return "Цайны эхлэх цаг HH:mm форматтай байна";
  }

  if (
    body.shiftBreaks !== undefined &&
    !Array.isArray(body.shiftBreaks)
  ) {
    return "Ээлжийн цайны цаг жагсаалт байх шаардлагатай";
  }

  const rawShiftBreaks = Array.isArray(body.shiftBreaks) ? body.shiftBreaks : [];
  const invalidShiftBreak = rawShiftBreaks.find((row) => {
    const startTime = cleanText(typeof row === "string" ? row : row?.startTime);

    return startTime && !isValidTimeString(startTime);
  });

  if (invalidShiftBreak) {
    return "Ээлжийн цайны эхлэх цаг HH:mm форматтай байна";
  }

  if (breakDurationMinutes > 0) {
    const shiftStartMinutes = parseTimeToMinutes(shiftStartTime, "09:00");
    const shiftMinutes = shiftHours * 60;
    const invalidBreakIndex = shiftBreaks.findIndex((item, index) => {
      const shiftStart = shiftStartMinutes + index * shiftMinutes;
      const shiftEnd = shiftStart + shiftMinutes;
      const breakStart = alignTimeToShift(item.startTime, shiftStart);

      return breakStart < shiftStart || breakStart + breakDurationMinutes > shiftEnd;
    });

    if (invalidBreakIndex >= 0) {
      return `${invalidBreakIndex + 1}-р ээлжийн цайны цаг тухайн ээлжийн хугацаанд багтсан байх шаардлагатай`;
    }
  }

  if (!isValidDateString(startDate) || !isValidDateString(endDate)) {
    return "Огноо YYYY-MM-DD форматтай байна";
  }

  if (parseDateString(startDate) > parseDateString(endDate)) {
    return "Эхлэх огноо дуусах огнооноос өмнө байна";
  }

  if (
    body.weekendDays !== undefined &&
    (!Array.isArray(body.weekendDays) ||
      body.weekendDays.some((day) => ![0, 6].includes(Number(day))))
  ) {
    return "weekendDays зөв байх шаардлагатай";
  }

  if (
    body.customHolidays !== undefined &&
    !Array.isArray(body.customHolidays)
  ) {
    return "Нэмэлт амралтын огноо жагсаалт байх шаардлагатай";
  }

  const rawCustomHolidays = Array.isArray(body.customHolidays)
    ? body.customHolidays.map(cleanText).filter(Boolean)
    : [];
  const invalidHoliday = rawCustomHolidays.find((date) => !isValidDateString(date));

  if (invalidHoliday) {
    return "Нэмэлт амралтын огноо YYYY-MM-DD форматтай байна";
  }

  const start = parseDateString(startDate);
  const end = parseDateString(endDate);
  const outsideHoliday = rawCustomHolidays.find((date) => {
    const holiday = parseDateString(date);
    return holiday < start || holiday > end;
  });

  if (outsideHoliday) {
    return "Нэмэлт амралтын огноо календарийн огнооны дотор байна";
  }

  return null;
};

const validateId = (id) => {
  if (!id) return "id шаардлагатай";
  if (!mongoose.Types.ObjectId.isValid(id)) return "id буруу байна";
  return null;
};

/* ================= GET ================= */
export async function GET(req) {
  try {
    await connectMongoDB();

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId");
    const id = searchParams.get("id");

    if (!userId) {
      return Response.json(
        { message: "userId шаардлагатай" },
        { status: 400 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json(
        { message: "userId буруу байна" },
        { status: 400 }
      );
    }

    if (id) {
      const idError = validateId(id);

      if (idError) {
        return Response.json({ message: idError }, { status: 400 });
      }

      const calendar = await Calendar.findOne({ _id: id, userId });

      return Response.json(calendar || {}, { status: 200 });
    }

    const calendars = await Calendar.find({ userId }).sort({
      createdAt: -1,
    });

    return Response.json(calendars, { status: 200 });
  } catch (error) {
    console.error("CALENDAR GET ERROR:", error);

    return Response.json(
      { message: "Алдаа гарлаа" },
      { status: 500 }
    );
  }
}

/* ================= POST ================= */
export async function POST(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const error = validateCalendar(body);

    if (error) {
      return Response.json({ message: error }, { status: 400 });
    }

    const calendar = await Calendar.create(cleanCalendar(body));

    return Response.json(calendar, { status: 201 });
  } catch (error) {
    console.error("CALENDAR CREATE ERROR:", error);

    return Response.json(
      { message: "Хадгалах үед алдаа гарлаа" },
      { status: 500 }
    );
  }
}

/* ================= PUT ================= */
export async function PUT(req) {
  try {
    await connectMongoDB();

    const body = await req.json();
    const id = body.id || body._id;
    const idError = validateId(id);

    if (idError) {
      return Response.json({ message: idError }, { status: 400 });
    }

    const error = validateCalendar(body);

    if (error) {
      return Response.json({ message: error }, { status: 400 });
    }

    const cleaned = cleanCalendar(body);
    const updated = await Calendar.findOneAndUpdate(
      { _id: id, userId: cleaned.userId },
      { $set: cleaned, $unset: { holidays: "" } },
      { new: true, runValidators: true, strict: false }
    );

    if (!updated) {
      return Response.json(
        { message: "Calendar олдсонгүй" },
        { status: 404 }
      );
    }

    return Response.json(updated, { status: 200 });
  } catch (error) {
    console.error("CALENDAR UPDATE ERROR:", error);

    return Response.json(
      { message: "Шинэчлэх үед алдаа гарлаа" },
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
    const userId = searchParams.get("userId");
    const idError = validateId(id);

    if (idError) {
      return Response.json({ message: idError }, { status: 400 });
    }

    if (userId && !mongoose.Types.ObjectId.isValid(userId)) {
      return Response.json(
        { message: "userId буруу байна" },
        { status: 400 }
      );
    }

    const deleted = userId
      ? await Calendar.findOneAndDelete({ _id: id, userId })
      : await Calendar.findByIdAndDelete(id);

    if (!deleted) {
      return Response.json(
        { message: "Calendar олдсонгүй" },
        { status: 404 }
      );
    }

    return Response.json(
      { message: "Calendar устгагдлаа" },
      { status: 200 }
    );
  } catch (error) {
    console.error("CALENDAR DELETE ERROR:", error);

    return Response.json(
      { message: "Устгахад алдаа гарлаа" },
      { status: 500 }
    );
  }
}
