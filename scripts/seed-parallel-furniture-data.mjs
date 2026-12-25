import fs from "fs";
import path from "path";
import process from "process";
import mongoose from "mongoose";

import Calendar from "../models/calendar.js";
import Demand from "../models/demand.js";
import Labor from "../models/labor.js";
import Machine from "../models/machine.js";
import Material from "../models/material.js";
import Process from "../models/process.js";
import Product from "../models/product.js";
import ProductionPlan from "../models/productionPlan.js";
import Routing from "../models/routing.js";

const SHIFT_HOURS = 9;

const loadEnv = () => {
  const envPaths = [".env.local", ".env"].map((file) => path.resolve(process.cwd(), file));

  envPaths.forEach((envPath) => {
    if (!fs.existsSync(envPath)) return;

    fs.readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return;

        const separatorIndex = trimmed.indexOf("=");
        if (separatorIndex === -1) return;

        const key = trimmed.slice(0, separatorIndex).trim();
        const value = trimmed.slice(separatorIndex + 1).trim().replace(/^["']|["']$/g, "");

        process.env[key] ||= value;
      });
  });
};

const insertKeyed = async (Model, rows) => {
  const docs = await Model.insertMany(rows.map(({ key, ...row }) => row));

  return Object.fromEntries(rows.map((row, index) => [row.key, docs[index]]));
};

const withStock = (calendarId, inputQuantity) => ({
  stock: inputQuantity,
  stockByCalendar: [
    {
      calendarId,
      inputQuantity,
      stock: inputQuantity,
    },
  ],
});

const areaQty = (lengthM, widthM, pieceCount = 1) =>
  Number((lengthM * widthM * pieceCount).toFixed(4));

const teamMembers = (prefix, count, availableTime, hourlyRate) =>
  Array.from({ length: count }, (_, index) => ({
    name: `${prefix} ${index + 1}`,
    availableTime,
    hourlyRate,
  }));

const team = (key, userId, name, prefix, count, availableTime, hourlyRate) => ({
  key,
  userId,
  name,
  laborType: "team",
  members: teamMembers(prefix, count, availableTime, hourlyRate),
  availableTime: count * availableTime,
  hourlyRate: count * hourlyRate,
});

const main = async () => {
  loadEnv();

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI not found in .env");
  }

  if (!mongoose.Types.ObjectId.isValid(process.env.SEED_USER_ID)) {
    throw new Error("Set SEED_USER_ID to a valid test user ID");
  }
  const userId = new mongoose.Types.ObjectId(process.env.SEED_USER_ID);

  await mongoose.connect(process.env.MONGODB_URI);

  await Promise.all([
    ProductionPlan.deleteMany({ userId }),
    Demand.deleteMany({ userId }),
    Product.deleteMany({ userId }),
    Routing.deleteMany({ userId }),
    Process.deleteMany({ userId }),
    Machine.deleteMany({ userId }),
    Labor.deleteMany({ userId }),
    Material.deleteMany({ userId }),
    Calendar.deleteMany({ userId }),
  ]);

  const calendar = await Calendar.create({
    userId,
    name: "2026 оны 5 сар - Нэг ээлжтэй тавилгын төлөвлөгөө",
    startDate: "2026-05-04",
    endDate: "2026-05-29",
    shiftStartTime: "09:00",
    shiftHours: SHIFT_HOURS,
    shiftCount: 1,
    shiftBreaks: [{ startTime: "13:00" }],
    breakStartTime: "13:00",
    breakAfterMinutes: 240,
    breakDurationMinutes: 60,
    workingDays: 20,
    weekendDays: [0, 6],
    customHolidayCount: 0,
  });

  const machines = await insertKeyed(
    Machine,
    [
      {
        key: "panelSaw",
        userId,
        name: "Хавтан зүсэгч",
        availableTime: SHIFT_HOURS,
        parallelUnits: 2,
        costPerHour: 44000,
      },
      {
        key: "edgeBander",
        userId,
        name: "Ирмэг наагч",
        availableTime: SHIFT_HOURS,
        parallelUnits: 1,
        costPerHour: 36000,
      },
      {
        key: "drill",
        userId,
        name: "Өрөмдлөгийн станц",
        availableTime: SHIFT_HOURS,
        parallelUnits: 2,
        costPerHour: 30000,
      },
      {
        key: "assemblyBench",
        userId,
        name: "Угсралтын ширээ",
        availableTime: SHIFT_HOURS,
        parallelUnits: 3,
        costPerHour: 22000,
      },
      {
        key: "sander",
        userId,
        name: "Зүлгүүрийн станц",
        availableTime: SHIFT_HOURS,
        parallelUnits: 2,
        costPerHour: 26000,
      },
      {
        key: "finishBooth",
        userId,
        name: "Будаг лакны камер",
        availableTime: SHIFT_HOURS,
        parallelUnits: 1,
        costPerHour: 41000,
      },
      {
        key: "packaging",
        userId,
        name: "Савлагааны ширээ",
        availableTime: SHIFT_HOURS,
        parallelUnits: 2,
        costPerHour: 18000,
      },
    ]
  );

  const labors = await insertKeyed(
    Labor,
    [
      team("cuttingTeam", userId, "Зүсэлтийн баг", "Зүсэлтийн оператор", 2, SHIFT_HOURS, 18000),
      team("edgeTeam", userId, "Ирмэг наалтын баг", "Ирмэг наагч", 1, SHIFT_HOURS, 17000),
      team("drillTeam", userId, "Өрөмдлөгийн баг", "Өрөмдлөгийн оператор", 2, SHIFT_HOURS, 16500),
      team("assemblyTeam", userId, "Угсралтын баг", "Угсрагч", 3, SHIFT_HOURS, 16000),
      team("sandingTeam", userId, "Зүлгүүрийн баг", "Зүлгүүрчин", 2, SHIFT_HOURS, 16000),
      team("finishTeam", userId, "Будаг лакны баг", "Будгийн оператор", 1, SHIFT_HOURS, 18000),
      team("packTeam", userId, "Шалгалт савлагааны баг", "Савлагааны ажилтан", 2, SHIFT_HOURS, 14000),
    ]
  );

  const processes = await insertKeyed(
    Process,
    [
      {
        key: "cutting",
        userId,
        name: "Хавтан зүсэх",
        defaultMachineId: machines.panelSaw._id,
        defaultLaborId: labors.cuttingTeam._id,
      },
      {
        key: "edging",
        userId,
        name: "Ирмэг наах",
        defaultMachineId: machines.edgeBander._id,
        defaultLaborId: labors.edgeTeam._id,
      },
      {
        key: "drilling",
        userId,
        name: "Өрөмдөх",
        defaultMachineId: machines.drill._id,
        defaultLaborId: labors.drillTeam._id,
      },
      {
        key: "assembly",
        userId,
        name: "Угсрах",
        defaultMachineId: machines.assemblyBench._id,
        defaultLaborId: labors.assemblyTeam._id,
      },
      {
        key: "sanding",
        userId,
        name: "Зүлгэх",
        defaultMachineId: machines.sander._id,
        defaultLaborId: labors.sandingTeam._id,
      },
      {
        key: "finishing",
        userId,
        name: "Будаг лак хийх",
        defaultMachineId: machines.finishBooth._id,
        defaultLaborId: labors.finishTeam._id,
      },
      {
        key: "packing",
        userId,
        name: "Шалгах савлах",
        defaultMachineId: machines.packaging._id,
        defaultLaborId: labors.packTeam._id,
      },
    ]
  );

  const materials = await insertKeyed(
    Material,
    [
      {
        key: "mdf18",
        userId,
        name: "MDF хавтан 18мм 2.8x2.07м",
        unit: "м²",
        usageType: "area",
        sheetLengthM: 2.8,
        sheetWidthM: 2.07,
        unitCost: 42000,
        ...withStock(calendar._id, 120),
      },
      {
        key: "laminated16",
        userId,
        name: "Ламинат хавтан 16мм 2.8x2.07м",
        unit: "м²",
        usageType: "area",
        sheetLengthM: 2.8,
        sheetWidthM: 2.07,
        unitCost: 36500,
        ...withStock(calendar._id, 115),
      },
      {
        key: "plywood12",
        userId,
        name: "Фанер 12мм 2.44x1.22м",
        unit: "м²",
        usageType: "area",
        sheetLengthM: 2.44,
        sheetWidthM: 1.22,
        unitCost: 30000,
        ...withStock(calendar._id, 80),
      },
      {
        key: "edgeBand",
        userId,
        name: "PVC ирмэг тууз 100м",
        unit: "метр",
        usageType: "length",
        rollLengthM: 100,
        unitCost: 850,
        ...withStock(calendar._id, 45),
      },
      {
        key: "chairLeg",
        userId,
        name: "Сандлын модон хөл",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 8200,
        ...withStock(calendar._id, 350),
      },
      {
        key: "tableLeg",
        userId,
        name: "Ширээний төмөр хөл",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 26000,
        ...withStock(calendar._id, 500),
      },
      {
        key: "screw",
        userId,
        name: "Шруп 100ш хайрцаг",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 100,
        unitCost: 90,
        ...withStock(calendar._id, 140),
      },
      {
        key: "hinge",
        userId,
        name: "Нугас",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 3600,
        ...withStock(calendar._id, 260),
      },
      {
        key: "drawerRail",
        userId,
        name: "Шургуулганы зам",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 12000,
        ...withStock(calendar._id, 180),
      },
      {
        key: "handle",
        userId,
        name: "Бариул",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 4500,
        ...withStock(calendar._id, 300),
      },
      {
        key: "glue",
        userId,
        name: "Модны цавуу 5л",
        unit: "литр",
        usageType: "liquid",
        packageQuantity: 5,
        unitCost: 6500,
        ...withStock(calendar._id, 45),
      },
      {
        key: "varnish",
        userId,
        name: "Лак 10л",
        unit: "литр",
        usageType: "liquid",
        packageQuantity: 10,
        unitCost: 9800,
        ...withStock(calendar._id, 30),
      },
      {
        key: "paint",
        userId,
        name: "Өнгөт будаг 10л",
        unit: "литр",
        usageType: "liquid",
        packageQuantity: 10,
        unitCost: 11000,
        ...withStock(calendar._id, 35),
      },
      {
        key: "packBox",
        userId,
        name: "Савлагааны хайрцаг",
        unit: "ш",
        usageType: "piece",
        packageQuantity: 1,
        unitCost: 3000,
        ...withStock(calendar._id, 350),
      },
    ]
  );

  const step = (order, processKey, machineKey, laborKey, duration, setupTime = 0) => ({
    order,
    processId: processes[processKey]._id,
    processName: processes[processKey].name,
    machineId: machines[machineKey]._id,
    laborId: labors[laborKey]._id,
    setupTime,
    duration,
    batchSize: 1,
  });

  const buildSteps = (durations) => {
    const map = {
      cutting: ["cutting", "panelSaw", "cuttingTeam"],
      edging: ["edging", "edgeBander", "edgeTeam"],
      drilling: ["drilling", "drill", "drillTeam"],
      assembly: ["assembly", "assemblyBench", "assemblyTeam"],
      sanding: ["sanding", "sander", "sandingTeam"],
      finishing: ["finishing", "finishBooth", "finishTeam"],
      packing: ["packing", "packaging", "packTeam"],
    };

    return Object.entries(durations).map(([processKey, duration], index) => {
      const [process, machine, labor] = map[processKey];
      return step(index + 1, process, machine, labor, duration);
    });
  };

  const routingRows = [
    ["chair", "Гал тогооны сандал routing", { cutting: 8, edging: 6, drilling: 5, assembly: 28, sanding: 12, finishing: 16, packing: 5 }],
    ["diningTable", "Хоолны ширээ routing", { cutting: 18, edging: 14, drilling: 12, assembly: 85, sanding: 35, finishing: 60, packing: 16 }],
    ["officeDesk", "Оффис ширээ routing", { cutting: 18, edging: 16, drilling: 14, assembly: 70, sanding: 22, finishing: 35, packing: 15 }],
    ["bookshelf", "Номын тавиур routing", { cutting: 24, edging: 22, drilling: 18, assembly: 110, sanding: 30, finishing: 70, packing: 16 }],
    ["tvStand", "ТВ тавиур routing", { cutting: 22, edging: 20, drilling: 18, assembly: 90, sanding: 28, finishing: 50, packing: 12 }],
    ["shoeCabinet", "Гутлын шүүгээ routing", { cutting: 20, edging: 18, drilling: 16, assembly: 88, sanding: 28, finishing: 48, packing: 12 }],
    ["wardrobe", "Хувцасны шкаф routing", { cutting: 45, edging: 42, drilling: 38, assembly: 320, sanding: 80, finishing: 600, packing: 35 }],
    ["dresser", "Комод routing", { cutting: 28, edging: 26, drilling: 24, assembly: 160, sanding: 42, finishing: 80, packing: 20 }],
    ["kidsDesk", "Хүүхдийн ширээ routing", { cutting: 12, edging: 10, drilling: 8, assembly: 45, sanding: 18, finishing: 28, packing: 9 }],
    ["coffeeTable", "Кофе ширээ routing", { cutting: 10, edging: 8, drilling: 6, assembly: 35, sanding: 14, finishing: 24, packing: 8 }],
  ];

  const routings = await insertKeyed(
    Routing,
    routingRows.map(([key, name, durations]) => ({
      key,
      userId,
      name,
      steps: buildSteps(durations),
    }))
  );

  const areaPart = (materialKey, itemName, lengthM, widthM, pieceCount, wastePercent = 6) => ({
    materialId: materials[materialKey]._id,
    processId: processes.cutting._id,
    itemName,
    lengthM,
    widthM,
    pieceCount,
    quantity: areaQty(lengthM, widthM, pieceCount),
    wastePercent,
  });

  const material = (materialKey, processKey, itemName, quantity, wastePercent = 2) => ({
    materialId: materials[materialKey]._id,
    processId: processes[processKey]._id,
    itemName,
    quantity,
    pieceCount: quantity,
    wastePercent,
  });

  const productRows = [
    {
      key: "chair",
      name: "Гал тогооны сандал",
      routing: "chair",
      price: 160000,
      demand: 70,
      materials: [
        areaPart("plywood12", "Суудлын хавтан", 0.46, 0.46, 1),
        areaPart("plywood12", "Нурууны хавтан", 0.48, 0.34, 1),
        material("chairLeg", "assembly", "Сандлын хөл", 4),
        material("edgeBand", "edging", "Ирмэг тууз", 2.8),
        material("screw", "assembly", "Шруп", 18),
        material("glue", "assembly", "Цавуу", 0.08),
        material("varnish", "finishing", "Лак", 0.14),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "diningTable",
      name: "Хоолны ширээ",
      routing: "diningTable",
      price: 880000,
      demand: 25,
      materials: [
        areaPart("mdf18", "Ширээний тавцан", 1.6, 0.85, 1),
        areaPart("mdf18", "Доод бэхэлгээ", 1.25, 0.12, 2),
        material("tableLeg", "assembly", "Ширээний хөл", 4),
        material("edgeBand", "edging", "Ирмэг тууз", 5.4),
        material("screw", "assembly", "Шруп", 32),
        material("glue", "assembly", "Цавуу", 0.14),
        material("varnish", "finishing", "Лак", 0.34),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "officeDesk",
      name: "Оффис ширээ",
      routing: "officeDesk",
      price: 820000,
      demand: 45,
      materials: [
        areaPart("laminated16", "Тавцан", 1.4, 0.7, 1),
        areaPart("laminated16", "Хажуу хавтан", 0.72, 0.55, 2),
        areaPart("laminated16", "Арын холбоос", 1.2, 0.32, 1),
        material("drawerRail", "assembly", "Шургуулганы зам", 2),
        material("handle", "assembly", "Бариул", 1),
        material("edgeBand", "edging", "Ирмэг тууз", 6.8),
        material("screw", "assembly", "Шруп", 42),
        material("glue", "assembly", "Цавуу", 0.18),
        material("paint", "finishing", "Будаг", 0.3),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "bookshelf",
      name: "Номын тавиур",
      routing: "bookshelf",
      price: 1150000,
      demand: 32,
      materials: [
        areaPart("laminated16", "Хажуу хавтан", 1.8, 0.32, 2),
        areaPart("laminated16", "Тавцан", 0.9, 0.32, 5),
        areaPart("plywood12", "Арын хавтан", 1.75, 0.86, 1),
        material("edgeBand", "edging", "Ирмэг тууз", 12.4),
        material("screw", "assembly", "Шруп", 58),
        material("glue", "assembly", "Цавуу", 0.24),
        material("paint", "finishing", "Будаг", 0.46),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "tvStand",
      name: "ТВ тавиур",
      routing: "tvStand",
      price: 950000,
      demand: 35,
      materials: [
        areaPart("laminated16", "Дээд доод хавтан", 1.35, 0.42, 2),
        areaPart("laminated16", "Хажуу хавтан", 0.48, 0.42, 2),
        areaPart("laminated16", "Дотор тавцан", 1.25, 0.36, 1),
        areaPart("plywood12", "Арын хавтан", 1.3, 0.45, 1),
        material("hinge", "assembly", "Нугас", 4),
        material("handle", "assembly", "Бариул", 2),
        material("edgeBand", "edging", "Ирмэг тууз", 10.2),
        material("screw", "assembly", "Шруп", 52),
        material("glue", "assembly", "Цавуу", 0.22),
        material("paint", "finishing", "Будаг", 0.38),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "shoeCabinet",
      name: "Гутлын шүүгээ",
      routing: "shoeCabinet",
      price: 820000,
      demand: 35,
      materials: [
        areaPart("laminated16", "Хажуу хавтан", 1.05, 0.35, 2),
        areaPart("laminated16", "Тавиур", 0.75, 0.3, 4),
        areaPart("laminated16", "Хаалга", 0.92, 0.36, 2),
        areaPart("plywood12", "Арын хавтан", 0.95, 0.75, 1),
        material("hinge", "assembly", "Нугас", 4),
        material("handle", "assembly", "Бариул", 2),
        material("edgeBand", "edging", "Ирмэг тууз", 10.8),
        material("screw", "assembly", "Шруп", 48),
        material("glue", "assembly", "Цавуу", 0.2),
        material("paint", "finishing", "Будаг", 0.34),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "wardrobe",
      name: "Хувцасны шкаф",
      routing: "wardrobe",
      price: 3400000,
      demand: 15,
      materials: [
        areaPart("laminated16", "Хажуу хавтан", 2.1, 0.55, 2),
        areaPart("laminated16", "Дээд доод хавтан", 1.2, 0.55, 2),
        areaPart("laminated16", "Тавиур", 1.15, 0.5, 3),
        areaPart("laminated16", "Хаалга", 2.05, 0.58, 2),
        areaPart("plywood12", "Арын хавтан", 2.05, 1.16, 1),
        material("hinge", "assembly", "Нугас", 6),
        material("handle", "assembly", "Бариул", 2),
        material("edgeBand", "edging", "Ирмэг тууз", 22),
        material("screw", "assembly", "Шруп", 96),
        material("glue", "assembly", "Цавуу", 0.35),
        material("paint", "finishing", "Будаг", 0.82),
        material("packBox", "packing", "Савлагаа", 2),
      ],
    },
    {
      key: "dresser",
      name: "Комод",
      routing: "dresser",
      price: 1350000,
      demand: 30,
      materials: [
        areaPart("laminated16", "Хажуу хавтан", 0.9, 0.45, 2),
        areaPart("laminated16", "Дээд доод хавтан", 0.95, 0.45, 2),
        areaPart("laminated16", "Шургуулганы нүүр", 0.9, 0.2, 4),
        areaPart("plywood12", "Арын хавтан", 0.85, 0.9, 1),
        material("drawerRail", "assembly", "Шургуулганы зам", 4),
        material("handle", "assembly", "Бариул", 4),
        material("edgeBand", "edging", "Ирмэг тууз", 13.6),
        material("screw", "assembly", "Шруп", 72),
        material("glue", "assembly", "Цавуу", 0.28),
        material("paint", "finishing", "Будаг", 0.5),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "kidsDesk",
      name: "Хүүхдийн ширээ",
      routing: "kidsDesk",
      price: 330000,
      demand: 50,
      materials: [
        areaPart("mdf18", "Тавцан", 0.9, 0.55, 1),
        areaPart("mdf18", "Хажуу хавтан", 0.65, 0.45, 2),
        areaPart("mdf18", "Арын холбоос", 0.8, 0.25, 1),
        material("edgeBand", "edging", "Ирмэг тууз", 5.2),
        material("screw", "assembly", "Шруп", 30),
        material("glue", "assembly", "Цавуу", 0.12),
        material("paint", "finishing", "Будаг", 0.24),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
    {
      key: "coffeeTable",
      name: "Кофе ширээ",
      routing: "coffeeTable",
      price: 280000,
      demand: 60,
      materials: [
        areaPart("mdf18", "Дээд тавцан", 0.8, 0.5, 1),
        areaPart("mdf18", "Доод тавцан", 0.7, 0.4, 1),
        material("tableLeg", "assembly", "Богино төмөр хөл", 4),
        material("edgeBand", "edging", "Ирмэг тууз", 4.8),
        material("screw", "assembly", "Шруп", 24),
        material("glue", "assembly", "Цавуу", 0.1),
        material("varnish", "finishing", "Лак", 0.2),
        material("packBox", "packing", "Савлагаа", 1),
      ],
    },
  ];

  const products = await insertKeyed(
    Product,
    productRows.map(({ key, name, routing, price, materials: rows }) => ({
      key,
      userId,
      name,
      routingId: routings[routing]._id,
      price,
      cost: 0,
      materials: rows,
    }))
  );

  await Demand.insertMany(
    productRows.map((row) => ({
      userId,
      productId: products[row.key]._id,
      demandByCalendar: [{ calendarId: calendar._id, quantity: row.demand }],
    }))
  );

  const totalDemand = productRows.reduce((sum, row) => sum + row.demand, 0);

  console.log("One-shift furniture seed inserted");
  console.log(`userId: ${userId.toString()}`);
  console.log(`calendarId: ${calendar._id.toString()}`);
  console.log(`calendar: 1 shift, 09:00-18:00, lunch 13:00-14:00, 20 working days`);
  console.log(`products: ${productRows.length}, totalDemand: ${totalDemand}`);
  console.log(`machines: 7, labors: 7, materials: 14`);

  await mongoose.disconnect();
};

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
