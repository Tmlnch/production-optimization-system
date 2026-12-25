import fs from "fs";
import mongoose from "mongoose";

import Calendar from "../models/calendar.js";
import Machine from "../models/machine.js";
import Labor from "../models/labor.js";
import Material from "../models/material.js";
import Process from "../models/process.js";
import Routing from "../models/routing.js";
import Product from "../models/product.js";
import Demand from "../models/demand.js";

const userIdArg = process.argv.find((arg) => arg.startsWith("--userId="));

const loadEnv = () => {
  const envFiles = [".env.local", ".env"];

  for (const envFile of envFiles) {
    if (!fs.existsSync(envFile)) continue;

    const lines = fs.readFileSync(envFile, "utf8").split("\n");

    for (const line of lines) {
      const match = line.match(/^\s*([^#=]+)=(.*)\s*$/);
      if (!match) continue;

      const key = match[1].trim();
      const value = match[2].trim().replace(/^["']|["']$/g, "");
      process.env[key] ||= value;
    }
  }
};

const toObjectId = (value) => new mongoose.Types.ObjectId(value);
const toNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;

  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

const padDatePart = (value) => String(value).padStart(2, "0");
const formatDate = (date) => [
  date.getFullYear(),
  padDatePart(date.getMonth() + 1),
  padDatePart(date.getDate()),
].join("-");

const parseDateString = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const calculateWorkingDays = (
  startDateValue,
  endDateValue,
  weekendDays,
  customHolidayCount = 0
) => {
  const startDate = parseDateString(startDateValue);
  const endDate = parseDateString(endDateValue);
  const restDays = new Set(weekendDays);
  let count = 0;
  const cursor = new Date(startDate);

  while (cursor <= endDate) {
    if (!restDays.has(cursor.getDay())) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }

  return Math.max(0, count - customHolidayCount);
};

const monthRange = (year, month) => ({
  startDate: formatDate(new Date(year, month - 1, 1)),
  endDate: formatDate(new Date(year, month, 0)),
});

const formatMoney = (value) =>
  toNumber(value, 0).toLocaleString("mn-MN", { maximumFractionDigits: 2 });

const calculateAdvancedMachineCost = (machine) => {
  const electricityCost = toNumber(machine.powerKw, 0) * toNumber(machine.electricityPrice, 0);
  const lifetimeHours = toNumber(machine.lifetimeHours, 0);
  const depreciationCost =
    lifetimeHours > 0
      ? (toNumber(machine.equipmentPrice, 0) + toNumber(machine.maintenanceCost, 0)) /
        lifetimeHours
      : 0;

  return Number((electricityCost + depreciationCost).toFixed(2));
};

const createSimpleMachine = ({ name, availableTime, costPerHour, parallelUnits = 1 }) => ({
  name,
  availableTime,
  parallelUnits,
  costPerHour,
  advancedCost: false,
  equipmentPrice: 0,
  electricityPrice: 0,
  powerKw: 0,
  maintenanceCost: 0,
  lifetimeHours: 0,
});

const createAdvancedMachine = (machine) => ({
  ...machine,
  parallelUnits: machine.parallelUnits || 1,
  advancedCost: true,
  costPerHour: calculateAdvancedMachineCost(machine),
});

const createWorker = ({ name, availableTime, hourlyRate }) => ({
  name,
  laborType: "worker",
  members: [{ name, availableTime, hourlyRate }],
  availableTime,
  hourlyRate,
});

const createTeam = ({ name, members }) => ({
  name,
  laborType: "team",
  members,
  availableTime: members.reduce(
    (sum, member) => sum + toNumber(member.availableTime, 0),
    0
  ),
  hourlyRate: members.reduce(
    (sum, member) => sum + toNumber(member.hourlyRate, 0),
    0
  ),
});

const upsertByName = async (Model, userId, item) =>
  Model.findOneAndUpdate(
    { userId, name: item.name },
    { $set: { ...item, userId } },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

const getByName = (map, name) => {
  const item = map.get(name);
  if (!item) throw new Error(`Seed reference not found: ${name}`);
  return item;
};

const getMachineCost = (machine, duration) =>
  ((toNumber(machine?.costPerHour, 0) / 60) * toNumber(duration, 0));

const getLaborCost = (labor, duration) =>
  ((toNumber(labor?.hourlyRate, 0) / 60) * toNumber(duration, 0));

const getStepDuration = (step, quantity = 1) => {
  const setupTime = Math.max(0, toNumber(step.setupTime, 0));
  const duration = Math.max(0, toNumber(step.duration, 0));
  const amount = Math.max(1, toNumber(quantity, 1));

  return setupTime + duration * amount;
};

const clampPercent = (value) => Math.min(100, Math.max(0, toNumber(value, 0)));

const getEffectiveMaterialQuantity = (row) => {
  const quantity = toNumber(row.quantity, 0);
  const wasteRate = clampPercent(row.wastePercent) / 100;
  const reusableRate = clampPercent(row.reusablePercent) / 100;

  return quantity * (1 + wasteRate * (1 - reusableRate));
};

const calculateRoutingCost = (steps) =>
  steps.reduce(
    (sum, step) => {
      const stepDuration = getStepDuration(step, 1);

      return sum +
        getMachineCost(step.machineId, stepDuration) +
        getLaborCost(step.laborId, stepDuration);
    },
    0
  );

const calculateMaterialCost = (materials) =>
  materials.reduce(
    (sum, row) =>
      sum + toNumber(row.materialId?.unitCost, 0) * getEffectiveMaterialQuantity(row),
    0
  );

const mapById = (items) =>
  new Map(items.map((item) => [item._id.toString(), item]));

async function main() {
  loadEnv();
  const USER_ID = userIdArg?.split("=")[1] || process.env.SEED_USER_ID;

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI not found in .env");
  }

  if (!mongoose.Types.ObjectId.isValid(USER_ID)) {
    throw new Error(`Invalid userId: ${USER_ID}`);
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const userId = toObjectId(USER_ID);
  const april = monthRange(2026, 4);
  const may = monthRange(2026, 5);

  const calendarSeed = [
    {
      name: "2026-04 Энгийн горим",
      ...april,
      shiftHours: 8,
      shiftCount: 1,
      shiftStartTime: "09:00",
      weekendDays: [0, 6],
      customHolidayCount: 1,
    },
    {
      name: "2026-04 Ачаалалтай горим",
      ...april,
      shiftHours: 8,
      shiftCount: 2,
      shiftStartTime: "08:00",
      weekendDays: [0],
      customHolidayCount: 0,
    },
    {
      name: "2026-05 Энгийн горим",
      ...may,
      shiftHours: 8,
      shiftCount: 1,
      shiftStartTime: "09:00",
      weekendDays: [0, 6],
      customHolidayCount: 2,
    },
    {
      name: "2026-05 Экспортын горим",
      ...may,
      shiftHours: 8,
      shiftCount: 2,
      shiftStartTime: "08:00",
      weekendDays: [0],
      customHolidayCount: 0,
    },
  ].map((calendar) => ({
    ...calendar,
    workingDays: calculateWorkingDays(
      calendar.startDate,
      calendar.endDate,
      calendar.weekendDays,
      calendar.customHolidayCount
    ),
  }));

  const calendarDocs = await Promise.all(
    calendarSeed.map((calendar) => upsertByName(Calendar, userId, calendar))
  );
  const calendars = new Map(calendarDocs.map((calendar) => [calendar.name, calendar]));

  const machineSeed = [
    createSimpleMachine({ name: "Хавтан хөрөө", availableTime: 8, parallelUnits: 2, costPerHour: 18500 }),
    createAdvancedMachine({
      name: "CNC зүсэгч",
      availableTime: 7,
      parallelUnits: 1,
      equipmentPrice: 125000000,
      electricityPrice: 285,
      powerKw: 12,
      maintenanceCost: 9000000,
      lifetimeHours: 18000,
    }),
    createAdvancedMachine({
      name: "Ирмэг наагч",
      availableTime: 8,
      parallelUnits: 1,
      equipmentPrice: 68000000,
      electricityPrice: 285,
      powerKw: 7.5,
      maintenanceCost: 5200000,
      lifetimeHours: 16000,
    }),
    createSimpleMachine({ name: "Өрмийн машин", availableTime: 8, parallelUnits: 2, costPerHour: 10800 }),
    createSimpleMachine({ name: "Зүлгүүрийн машин", availableTime: 7, parallelUnits: 2, costPerHour: 9800 }),
    createAdvancedMachine({
      name: "Будгийн камер",
      availableTime: 6,
      parallelUnits: 1,
      equipmentPrice: 84000000,
      electricityPrice: 285,
      powerKw: 10,
      maintenanceCost: 7600000,
      lifetimeHours: 15000,
    }),
    createAdvancedMachine({
      name: "Хүйтэн пресс",
      availableTime: 8,
      parallelUnits: 1,
      equipmentPrice: 54000000,
      electricityPrice: 285,
      powerKw: 5.5,
      maintenanceCost: 4300000,
      lifetimeHours: 17000,
    }),
    createSimpleMachine({ name: "Савлагааны ширээ", availableTime: 8, parallelUnits: 2, costPerHour: 4200 }),
  ];

  const machineDocs = await Promise.all(
    machineSeed.map((machine) => upsertByName(Machine, userId, machine))
  );
  const machines = new Map(machineDocs.map((machine) => [machine.name, machine]));
  const machinesById = mapById(machineDocs);

  const laborSeed = [
    createTeam({
      name: "Мужааны баг",
      members: [
        { name: "Ахлах мужаан", availableTime: 8, hourlyRate: 13000 },
        { name: "Мужаан 1", availableTime: 8, hourlyRate: 10000 },
        { name: "Мужаан 2", availableTime: 8, hourlyRate: 10000 },
      ],
    }),
    createWorker({ name: "CNC оператор", availableTime: 7, hourlyRate: 14500 }),
    createTeam({
      name: "Угсралтын баг",
      members: [
        { name: "Угсралтын ахлагч", availableTime: 8, hourlyRate: 12000 },
        { name: "Угсрагч 1", availableTime: 8, hourlyRate: 9000 },
        { name: "Угсрагч 2", availableTime: 8, hourlyRate: 9000 },
      ],
    }),
    createTeam({
      name: "Өнгөлгөөний баг",
      members: [
        { name: "Ахлах өнгөлгөөчин", availableTime: 7, hourlyRate: 11500 },
        { name: "Өнгөлгөөчин", availableTime: 7, hourlyRate: 9300 },
      ],
    }),
    createWorker({ name: "Будгийн ажилтан", availableTime: 6, hourlyRate: 12000 }),
    createWorker({ name: "Савлагааны ажилтан", availableTime: 8, hourlyRate: 8500 }),
    createWorker({ name: "Чанар шалгагч", availableTime: 8, hourlyRate: 9800 }),
  ];

  const laborDocs = await Promise.all(
    laborSeed.map((labor) => upsertByName(Labor, userId, labor))
  );
  const labors = new Map(laborDocs.map((labor) => [labor.name, labor]));
  const laborsById = mapById(laborDocs);

  const processSeed = [
    { name: "Материал задлах", machine: "Хавтан хөрөө", labor: "Мужааны баг" },
    { name: "CNC боловсруулалт", machine: "CNC зүсэгч", labor: "CNC оператор" },
    { name: "CNC зүсэлт", machine: "CNC зүсэгч", labor: "CNC оператор" },
    { name: "CNC өрөмдлөг", machine: "CNC зүсэгч", labor: "CNC оператор" },
    { name: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг" },
    { name: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг" },
    { name: "Пресслэх", machine: "Хүйтэн пресс", labor: "Мужааны баг" },
    { name: "Зүлгэх", machine: "Зүлгүүрийн машин", labor: "Өнгөлгөөний баг" },
    { name: "Будах", machine: "Будгийн камер", labor: "Будгийн ажилтан" },
    { name: "Угсрах", labor: "Угсралтын баг" },
    { name: "Чанар шалгах", labor: "Чанар шалгагч" },
    { name: "Мод тайрах", machine: "Хавтан хөрөө", labor: "Мужааны баг" },
    { name: "Савлах", machine: "Савлагааны ширээ", labor: "Савлагааны ажилтан" },
  ].map((processItem) => ({
    name: processItem.name,
    defaultMachineId: processItem.machine
      ? getByName(machines, processItem.machine)._id
      : undefined,
    defaultLaborId: processItem.labor
      ? getByName(labors, processItem.labor)._id
      : undefined,
  }));

  const processDocs = await Promise.all(
    processSeed.map((processItem) => upsertByName(Process, userId, processItem))
  );
  const processes = new Map(
    processDocs.map((processItem) => [processItem.name, processItem])
  );

  const getMaterialStockMultiplier = (material) => {
    if (material.stockInputType === "sheet") {
      return (toNumber(material.sheetLengthMm, 0) * toNumber(material.sheetWidthMm, 0)) / 1_000_000;
    }

    if (material.stockInputType === "roll") {
      return toNumber(material.rollLengthM, 0);
    }

    if (material.stockInputType === "box" || material.stockInputType === "container") {
      return toNumber(material.packageQuantity, 0);
    }

    if (material.stockInputType === "dimension") {
      return (
        toNumber(material.dimensionLengthMm, 0) *
        toNumber(material.dimensionWidthMm, 0) *
        toNumber(material.dimensionThicknessMm, 0)
      ) / 1_000_000_000;
    }

    return 1;
  };

  const stockByCalendar = (values, material) => {
    const multiplier = getMaterialStockMultiplier(material) || 1;

    return Object.entries(values).map(([calendarName, inputQuantity]) => ({
      calendarId: getByName(calendars, calendarName)._id,
      inputQuantity,
      stock: inputQuantity * multiplier,
    }));
  };

  const materialSeed = [
    {
      name: "MDF хавтан",
      unit: "м²",
      usageType: "area",
      stockInputType: "sheet",
      sheetLengthMm: 2440,
      sheetWidthMm: 1220,
      unitCost: 32000,
      values: {
        "2026-04 Энгийн горим": 175,
        "2026-04 Ачаалалтай горим": 255,
        "2026-05 Энгийн горим": 205,
        "2026-05 Экспортын горим": 302,
      },
    },
    {
      name: "Фанер хавтан",
      unit: "м²",
      usageType: "area",
      stockInputType: "sheet",
      sheetLengthMm: 2440,
      sheetWidthMm: 1220,
      unitCost: 41000,
      values: {
        "2026-04 Энгийн горим": 81,
        "2026-04 Ачаалалтай горим": 121,
        "2026-05 Энгийн горим": 94,
        "2026-05 Экспортын горим": 141,
      },
    },
    {
      name: "Хатуу мод",
      unit: "м³",
      usageType: "volume",
      stockInputType: "dimension",
      dimensionLengthMm: 3000,
      dimensionWidthMm: 120,
      dimensionThicknessMm: 60,
      unitCost: 1850000,
      values: {
        "2026-04 Энгийн горим": 833,
        "2026-04 Ачаалалтай горим": 1204,
        "2026-05 Энгийн горим": 926,
        "2026-05 Экспортын горим": 1389,
      },
    },
    {
      name: "Ирмэгийн тууз",
      unit: "метр",
      usageType: "length",
      stockInputType: "roll",
      rollLengthM: 200,
      unitCost: 1500,
      values: {
        "2026-04 Энгийн горим": 12,
        "2026-04 Ачаалалтай горим": 17,
        "2026-05 Энгийн горим": 14,
        "2026-05 Экспортын горим": 21,
      },
    },
    {
      name: "Шураг",
      unit: "ш",
      usageType: "piece",
      stockInputType: "box",
      packageQuantity: 1000,
      unitCost: 95,
      values: {
        "2026-04 Энгийн горим": 18,
        "2026-04 Ачаалалтай горим": 26,
        "2026-05 Энгийн горим": 22,
        "2026-05 Экспортын горим": 32,
      },
    },
    {
      name: "Тавилгын нугас",
      unit: "ш",
      usageType: "piece",
      stockInputType: "box",
      packageQuantity: 100,
      unitCost: 3800,
      values: {
        "2026-04 Энгийн горим": 18,
        "2026-04 Ачаалалтай горим": 26,
        "2026-05 Энгийн горим": 22,
        "2026-05 Экспортын горим": 30,
      },
    },
    {
      name: "Ролик зам",
      unit: "ш",
      usageType: "piece",
      stockInputType: "box",
      packageQuantity: 20,
      unitCost: 12000,
      values: {
        "2026-04 Энгийн горим": 30,
        "2026-04 Ачаалалтай горим": 45,
        "2026-05 Энгийн горим": 35,
        "2026-05 Экспортын горим": 55,
      },
    },
    {
      name: "Цавуу",
      unit: "кг",
      usageType: "volume",
      stockInputType: "container",
      packageQuantity: 20,
      unitCost: 12000,
      values: {
        "2026-04 Энгийн горим": 6.5,
        "2026-04 Ачаалалтай горим": 9.5,
        "2026-05 Энгийн горим": 7.5,
        "2026-05 Экспортын горим": 11.5,
      },
    },
    {
      name: "Лак / будаг",
      unit: "литр",
      usageType: "volume",
      stockInputType: "container",
      packageQuantity: 18,
      unitCost: 22000,
      values: {
        "2026-04 Энгийн горим": 10,
        "2026-04 Ачаалалтай горим": 14.5,
        "2026-05 Энгийн горим": 11.2,
        "2026-05 Экспортын горим": 16.7,
      },
    },
    {
      name: "Металл бариул",
      unit: "ш",
      usageType: "piece",
      stockInputType: "box",
      packageQuantity: 50,
      unitCost: 6500,
      values: {
        "2026-04 Энгийн горим": 18,
        "2026-04 Ачаалалтай горим": 26,
        "2026-05 Энгийн горим": 21,
        "2026-05 Экспортын горим": 30,
      },
    },
    {
      name: "Савлагааны картон",
      unit: "м²",
      usageType: "area",
      stockInputType: "sheet",
      sheetLengthMm: 1200,
      sheetWidthMm: 900,
      unitCost: 4500,
      values: {
        "2026-04 Энгийн горим": 222,
        "2026-04 Ачаалалтай горим": 296,
        "2026-05 Энгийн горим": 259,
        "2026-05 Экспортын горим": 370,
      },
    },
  ].map((material) => {
    const stockRows = stockByCalendar(material.values, material);

    return {
      name: material.name,
      unit: material.unit,
      usageType: material.usageType,
      stockInputType: material.stockInputType || "base",
      sheetLengthMm: material.sheetLengthMm || 0,
      sheetWidthMm: material.sheetWidthMm || 0,
      rollLengthM: material.rollLengthM || 0,
      packageQuantity: material.packageQuantity || 0,
      dimensionLengthMm: material.dimensionLengthMm || 0,
      dimensionWidthMm: material.dimensionWidthMm || 0,
      dimensionThicknessMm: material.dimensionThicknessMm || 0,
      unitCost: material.unitCost,
      stock: stockRows.reduce((sum, row) => sum + toNumber(row.stock, 0), 0),
      stockByCalendar: stockRows,
    };
  });

  const materialDocs = await Promise.all(
    materialSeed.map((material) => upsertByName(Material, userId, material))
  );
  const materials = new Map(materialDocs.map((material) => [material.name, material]));

  const getSetupTime = (processName) => {
    if (/CNC/.test(processName)) return 18;
    if (/Материал|Мод тайрах/.test(processName)) return 10;
    if (/Ирмэг/.test(processName)) return 8;
    if (/Өрөм/.test(processName)) return 6;
    if (/Пресс/.test(processName)) return 12;
    if (/Будах/.test(processName)) return 15;
    if (/Зүлг/.test(processName)) return 5;
    if (/Угсрах/.test(processName)) return 5;
    if (/Савлах|Чанар/.test(processName)) return 3;

    return 5;
  };

  const routeStep = (
    {
      processName,
      machine,
      labor,
      setupTime,
      duration,
      batchSize = 10,
    },
    index
  ) => ({
    order: index + 1,
    processId: getByName(processes, processName)._id,
    processName,
    machineId: machine ? getByName(machines, machine)._id : undefined,
    laborId: labor ? getByName(labors, labor)._id : undefined,
    setupTime: setupTime ?? getSetupTime(processName),
    duration,
    batchSize,
  });

  const routingSeed = [
    {
      name: "Оффис ширээ үйлдвэрлэх",
      steps: [
        { processName: "Материал задлах", machine: "Хавтан хөрөө", labor: "Мужааны баг", duration: 16 },
        { processName: "CNC боловсруулалт", machine: "CNC зүсэгч", labor: "CNC оператор", duration: 14 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 12 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 10 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 22 },
        { processName: "Чанар шалгах", labor: "Чанар шалгагч", duration: 6 },
      ],
    },
    {
      name: "Номын тавиур үйлдвэрлэх",
      steps: [
        { processName: "Материал задлах", machine: "Хавтан хөрөө", labor: "Мужааны баг", duration: 14 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 11 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 9 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 18 },
        { processName: "Чанар шалгах", labor: "Чанар шалгагч", duration: 5 },
      ],
    },
    {
      name: "Гал тогооны доод шүүгээ үйлдвэрлэх",
      steps: [
        { processName: "CNC зүсэлт", machine: "CNC зүсэгч", labor: "CNC оператор", duration: 42 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 28 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 21 },
        { processName: "Пресслэх", machine: "Хүйтэн пресс", labor: "Мужааны баг", duration: 16 },
        { processName: "Зүлгэх", machine: "Зүлгүүрийн машин", labor: "Өнгөлгөөний баг", duration: 18 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 42 },
        { processName: "Чанар шалгах", labor: "Чанар шалгагч", duration: 8 },
      ],
    },
    {
      name: "Хувцасны шкаф үйлдвэрлэх",
      steps: [
        { processName: "Материал задлах", machine: "Хавтан хөрөө", labor: "Мужааны баг", duration: 26 },
        { processName: "CNC өрөмдлөг", machine: "CNC зүсэгч", labor: "CNC оператор", duration: 34 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 32 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 24 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 58 },
        { processName: "Чанар шалгах", labor: "Чанар шалгагч", duration: 10 },
      ],
    },
    {
      name: "Модон сандал үйлдвэрлэх",
      steps: [
        { processName: "Мод тайрах", machine: "Хавтан хөрөө", labor: "Мужааны баг", duration: 12 },
        { processName: "Пресслэх", machine: "Хүйтэн пресс", labor: "Мужааны баг", duration: 10 },
        { processName: "Зүлгэх", machine: "Зүлгүүрийн машин", labor: "Өнгөлгөөний баг", duration: 18 },
        { processName: "Будах", machine: "Будгийн камер", labor: "Будгийн ажилтан", duration: 18 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 20 },
        { processName: "Савлах", machine: "Савлагааны ширээ", labor: "Савлагааны ажилтан", duration: 8 },
      ],
    },
    {
      name: "TV тавиур үйлдвэрлэх",
      steps: [
        { processName: "CNC зүсэлт", machine: "CNC зүсэгч", labor: "CNC оператор", duration: 28 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 20 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 14 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 32 },
        { processName: "Савлах", machine: "Савлагааны ширээ", labor: "Савлагааны ажилтан", duration: 8 },
      ],
    },
    {
      name: "Ажлын ширээний тумба үйлдвэрлэх",
      steps: [
        { processName: "Материал задлах", machine: "Хавтан хөрөө", labor: "Мужааны баг", duration: 13 },
        { processName: "Ирмэг наах", machine: "Ирмэг наагч", labor: "Угсралтын баг", duration: 14 },
        { processName: "Өрөмдөх", machine: "Өрмийн машин", labor: "Угсралтын баг", duration: 11 },
        { processName: "Угсрах", labor: "Угсралтын баг", duration: 21 },
        { processName: "Савлах", machine: "Савлагааны ширээ", labor: "Савлагааны ажилтан", duration: 7 },
      ],
    },
  ].map((routing) => ({
    ...routing,
    steps: routing.steps.map(routeStep),
  }));

  const routingDocs = await Promise.all(
    routingSeed.map((routing) => upsertByName(Routing, userId, routing))
  );
  const routings = new Map(routingDocs.map((routing) => [routing.name, routing]));

  const materialWasteDefaults = {
    "MDF хавтан": { wastePercent: 8, reusablePercent: 35 },
    "Фанер хавтан": { wastePercent: 7, reusablePercent: 30 },
    "Хатуу мод": { wastePercent: 12, reusablePercent: 25 },
    "Ирмэгийн тууз": { wastePercent: 5, reusablePercent: 10 },
    "Лак / будаг": { wastePercent: 6, reusablePercent: 0 },
    "Цавуу": { wastePercent: 4, reusablePercent: 0 },
    "Савлагааны картон": { wastePercent: 3, reusablePercent: 20 },
  };

  const productMaterial = (name, quantity, wastePercent, reusablePercent, remnantQuantity = 0) => {
    const defaults = materialWasteDefaults[name] || {};

    return {
      materialId: getByName(materials, name),
      quantity,
      wastePercent: wastePercent ?? defaults.wastePercent ?? 0,
      reusablePercent: reusablePercent ?? defaults.reusablePercent ?? 0,
      remnantQuantity,
    };
  };

  const productSeed = [
    {
      name: "Оффис ширээ",
      routing: "Оффис ширээ үйлдвэрлэх",
      price: 320000,
      materials: [
        productMaterial("MDF хавтан", 2.8, undefined, undefined, 0.18),
        productMaterial("Ирмэгийн тууз", 11),
        productMaterial("Шураг", 28),
        productMaterial("Металл бариул", 3),
        productMaterial("Цавуу", 0.25),
        productMaterial("Савлагааны картон", 1.3),
      ],
    },
    {
      name: "Номын тавиур",
      routing: "Номын тавиур үйлдвэрлэх",
      price: 210000,
      materials: [
        productMaterial("MDF хавтан", 2.4),
        productMaterial("Ирмэгийн тууз", 10),
        productMaterial("Шураг", 24),
        productMaterial("Цавуу", 0.18),
        productMaterial("Савлагааны картон", 1.1),
      ],
    },
    {
      name: "Гал тогооны доод шүүгээ",
      routing: "Гал тогооны доод шүүгээ үйлдвэрлэх",
      price: 760000,
      materials: [
        productMaterial("MDF хавтан", 4.8, undefined, undefined, 0.32),
        productMaterial("Фанер хавтан", 1.4, undefined, undefined, 0.08),
        productMaterial("Ирмэгийн тууз", 20),
        productMaterial("Шураг", 54),
        productMaterial("Тавилгын нугас", 4),
        productMaterial("Металл бариул", 2),
        productMaterial("Цавуу", 0.55),
        productMaterial("Лак / будаг", 0.9),
        productMaterial("Савлагааны картон", 1.8),
      ],
    },
    {
      name: "Хувцасны шкаф",
      routing: "Хувцасны шкаф үйлдвэрлэх",
      price: 950000,
      materials: [
        productMaterial("MDF хавтан", 7.2, undefined, undefined, 0.45),
        productMaterial("Фанер хавтан", 2.1, undefined, undefined, 0.12),
        productMaterial("Ирмэгийн тууз", 26),
        productMaterial("Шураг", 86),
        productMaterial("Тавилгын нугас", 8),
        productMaterial("Металл бариул", 4),
        productMaterial("Цавуу", 0.8),
        productMaterial("Лак / будаг", 1.2),
        productMaterial("Савлагааны картон", 2.4),
      ],
    },
    {
      name: "Модон сандал",
      routing: "Модон сандал үйлдвэрлэх",
      price: 190000,
      materials: [
        productMaterial("Хатуу мод", 0.035),
        productMaterial("Шураг", 16),
        productMaterial("Цавуу", 0.2),
        productMaterial("Лак / будаг", 0.6),
        productMaterial("Савлагааны картон", 0.5),
      ],
    },
    {
      name: "TV тавиур",
      routing: "TV тавиур үйлдвэрлэх",
      price: 410000,
      materials: [
        productMaterial("MDF хавтан", 3.6, undefined, undefined, 0.22),
        productMaterial("Ирмэгийн тууз", 15),
        productMaterial("Шураг", 42),
        productMaterial("Ролик зам", 2),
        productMaterial("Металл бариул", 2),
        productMaterial("Цавуу", 0.3),
        productMaterial("Савлагааны картон", 1.5),
      ],
    },
    {
      name: "Ажлын ширээний тумба",
      routing: "Ажлын ширээний тумба үйлдвэрлэх",
      price: 290000,
      materials: [
        productMaterial("MDF хавтан", 2.1),
        productMaterial("Фанер хавтан", 0.8),
        productMaterial("Ирмэгийн тууз", 14),
        productMaterial("Шураг", 34),
        productMaterial("Ролик зам", 3),
        productMaterial("Металл бариул", 3),
        productMaterial("Цавуу", 0.25),
        productMaterial("Лак / будаг", 0.45),
        productMaterial("Савлагааны картон", 1.2),
      ],
    },
  ];

  const productDocs = [];
  for (const product of productSeed) {
    const routing = getByName(routings, product.routing);
    const populatedSteps = (routing.steps || []).map((step) => ({
      ...(step.toObject?.() ?? step),
      machineId: step.machineId ? machinesById.get(step.machineId.toString()) : null,
      laborId: step.laborId ? laborsById.get(step.laborId.toString()) : null,
    }));
    const cost = calculateRoutingCost(populatedSteps) + calculateMaterialCost(product.materials);
    const cleanedMaterials = product.materials.map((row) => ({
      materialId: row.materialId._id,
      quantity: row.quantity,
      wastePercent: clampPercent(row.wastePercent),
      reusablePercent: clampPercent(row.reusablePercent),
      remnantQuantity: Math.max(0, toNumber(row.remnantQuantity, 0)),
    }));

    const doc = await Product.findOneAndUpdate(
      { userId, name: product.name },
      {
        $set: {
          userId,
          name: product.name,
          routingId: routing._id,
          materials: cleanedMaterials,
          cost,
          price: product.price,
        },
      },
      { upsert: true, returnDocument: "after", runValidators: true }
    );

    productDocs.push(doc);
  }
  const products = new Map(productDocs.map((product) => [product.name, product]));

  const demandSeed = [
    {
      calendar: "2026-04 Энгийн горим",
      values: {
        "Оффис ширээ": 140,
        "Номын тавиур": 110,
        "Гал тогооны доод шүүгээ": 80,
        "Хувцасны шкаф": 80,
        "Модон сандал": 140,
        "TV тавиур": 150,
        "Ажлын ширээний тумба": 100,
      },
    },
    {
      calendar: "2026-04 Ачаалалтай горим",
      values: {
        "Оффис ширээ": 190,
        "Номын тавиур": 160,
        "Гал тогооны доод шүүгээ": 110,
        "Хувцасны шкаф": 110,
        "Модон сандал": 220,
        "TV тавиур": 200,
        "Ажлын ширээний тумба": 140,
      },
    },
    {
      calendar: "2026-05 Энгийн горим",
      values: {
        "Оффис ширээ": 155,
        "Номын тавиур": 125,
        "Гал тогооны доод шүүгээ": 90,
        "Хувцасны шкаф": 90,
        "Модон сандал": 165,
        "TV тавиур": 170,
        "Ажлын ширээний тумба": 110,
      },
    },
    {
      calendar: "2026-05 Экспортын горим",
      values: {
        "Оффис ширээ": 220,
        "Номын тавиур": 180,
        "Гал тогооны доод шүүгээ": 125,
        "Хувцасны шкаф": 130,
        "Модон сандал": 240,
        "TV тавиур": 250,
        "Ажлын ширээний тумба": 170,
      },
    },
  ];

  const demandByProduct = new Map();

  for (const demandGroup of demandSeed) {
    const calendar = getByName(calendars, demandGroup.calendar);

    for (const [productName, quantity] of Object.entries(demandGroup.values)) {
      const product = getByName(products, productName);
      const key = product._id.toString();
      const existing = demandByProduct.get(key) || {
        productId: product._id,
        demandByCalendar: [],
      };

      existing.demandByCalendar.push({
        calendarId: calendar._id,
        quantity,
      });

      demandByProduct.set(key, existing);
    }
  }

  await Demand.deleteMany({ userId });

  for (const demand of demandByProduct.values()) {
    await Demand.create({
      userId,
      productId: demand.productId,
      demandByCalendar: demand.demandByCalendar,
    });
  }

  console.log("Seed completed successfully");
  console.log(
    JSON.stringify(
      {
        userId: USER_ID,
        calendars: calendarDocs.length,
        machines: machineDocs.length,
        labors: laborDocs.length,
        materials: materialDocs.length,
        processes: processDocs.length,
        routings: routingDocs.length,
        products: productDocs.length,
        demandRows: demandSeed.reduce(
          (sum, group) => sum + Object.keys(group.values).length,
          0
        ),
        demandGroups: demandByProduct.size,
        machineCostPreview: machineDocs.slice(0, 3).map((machine) => ({
          name: machine.name,
          costPerHour: formatMoney(machine.costPerHour),
        })),
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Seed failed:", error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
