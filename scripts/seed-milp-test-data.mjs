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
import ProductionPlan from "../models/productionPlan.js";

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

const resetFactoryData = async (userId) => {
  const models = [
    Calendar,
    Machine,
    Labor,
    Material,
    Process,
    Routing,
    Product,
    Demand,
    ProductionPlan,
  ];

  await Promise.all(models.map((Model) => Model.deleteMany({ userId })));
};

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

  const userId = new mongoose.Types.ObjectId(USER_ID);
  await resetFactoryData(userId);

  const calendar = await Calendar.create({
    userId,
    name: "MILP жижиг шалгалт",
    startDate: "2026-05-18",
    endDate: "2026-05-18",
    workingDays: 1,
    shiftCount: 1,
    shiftHours: 8,
    shiftStartTime: "09:00",
    breakDurationMinutes: 0,
    weekendDays: [],
    customHolidays: [],
    customHolidayCount: 0,
  });

  const machine = await Machine.create({
    userId,
    name: "MILP машин",
    availableTime: 8,
    parallelUnits: 1,
    costPerHour: 0,
  });

  const cutterMachine = await Machine.create({
    userId,
    name: "Хавтан зүсэгч тест",
    availableTime: 8,
    parallelUnits: 1,
    costPerHour: 0,
  });

  const material = await Material.create({
    userId,
    name: "MILP материал",
    unit: "ш",
    usageType: "piece",
    packageQuantity: 1,
    unitCost: 0,
    stock: 7,
    stockByCalendar: [
      {
        calendarId: calendar._id,
        inputQuantity: 7,
        stock: 7,
      },
    ],
  });

  const sheetMaterial = await Material.create({
    userId,
    name: "Фанер зүсэлтийн тест",
    unit: "м²",
    usageType: "area",
    sheetLengthM: 2,
    sheetWidthM: 1,
    unitCost: 0,
    stock: 6,
    stockByCalendar: [
      {
        calendarId: calendar._id,
        inputQuantity: 3,
        stock: 6,
      },
    ],
  });

  const manufacturingProcess = await Process.create({
    userId,
    name: "MILP процесс",
    defaultMachineId: machine._id,
  });

  const cuttingProcess = await Process.create({
    userId,
    name: "Хавтан зүсэх тест",
    defaultMachineId: cutterMachine._id,
  });

  const [routeA, routeB, routeCutting, routeReuse] = await Routing.create([
    {
      userId,
      name: "A бүтээгдэхүүний дамжлага",
      steps: [
        {
          order: 1,
          processId: manufacturingProcess._id,
          processName: manufacturingProcess.name,
          machineId: machine._id,
          setupTime: 0,
          duration: 120,
        },
      ],
    },
    {
      userId,
      name: "B бүтээгдэхүүний дамжлага",
      steps: [
        {
          order: 1,
          processId: manufacturingProcess._id,
          processName: manufacturingProcess.name,
          machineId: machine._id,
          setupTime: 0,
          duration: 60,
        },
      ],
    },
    {
      userId,
      name: "Хавтан тест бүтээгдэхүүний дамжлага",
      steps: [
        {
          order: 1,
          processId: cuttingProcess._id,
          processName: cuttingProcess.name,
          machineId: cutterMachine._id,
          setupTime: 0,
          duration: 30,
        },
      ],
    },
    {
      userId,
      name: "C үлдэгдэл ашиглах бүтээгдэхүүний дамжлага",
      steps: [
        {
          order: 1,
          processId: cuttingProcess._id,
          processName: cuttingProcess.name,
          machineId: cutterMachine._id,
          setupTime: 0,
          duration: 20,
        },
      ],
    },
  ]);

  const productA = await Product.create({
    userId,
    name: "A бүтээгдэхүүн",
    routingId: routeA._id,
    price: 40,
    cost: 0,
    materials: [
      {
        materialId: material._id,
        processId: manufacturingProcess._id,
        itemName: "A материал",
        quantity: 1,
        wastePercent: 0,
      },
    ],
  });

  const productB = await Product.create({
    userId,
    name: "B бүтээгдэхүүн",
    routingId: routeB._id,
    price: 30,
    cost: 0,
    materials: [
      {
        materialId: material._id,
        processId: manufacturingProcess._id,
        itemName: "B материал",
        quantity: 2,
        wastePercent: 0,
      },
    ],
  });

  const cuttingProduct = await Product.create({
    userId,
    name: "Хавтан зүсэлтийн тест бүтээгдэхүүн",
    routingId: routeCutting._id,
    price: 50,
    cost: 0,
    materials: [
      {
        materialId: sheetMaterial._id,
        processId: cuttingProcess._id,
        itemName: "Хажуу хавтан",
        lengthM: 1.2,
        widthM: 0.4,
        pieceCount: 2,
        quantity: 0,
        wastePercent: 10,
      },
    ],
  });

  const reuseProduct = await Product.create({
    userId,
    name: "C үлдэгдэл ашиглах бүтээгдэхүүн",
    routingId: routeReuse._id,
    price: 20,
    cost: 0,
    materials: [
      {
        materialId: sheetMaterial._id,
        processId: cuttingProcess._id,
        itemName: "C жижиг хавтан",
        lengthM: 0.7,
        widthM: 0.8,
        pieceCount: 1,
        quantity: 0,
        wastePercent: 0,
      },
    ],
  });

  await Demand.create([
    {
      userId,
      productId: productA._id,
      demandByCalendar: [{ calendarId: calendar._id, quantity: 4 }],
    },
    {
      userId,
      productId: productB._id,
      demandByCalendar: [{ calendarId: calendar._id, quantity: 4 }],
    },
    {
      userId,
      productId: cuttingProduct._id,
      demandByCalendar: [{ calendarId: calendar._id, quantity: 3 }],
    },
    {
      userId,
      productId: reuseProduct._id,
      demandByCalendar: [{ calendarId: calendar._id, quantity: 3 }],
    },
  ]);

  console.log("MILP small test data seeded");
  console.log(
    JSON.stringify(
      {
        userId: USER_ID,
        calendarId: calendar._id.toString(),
        expectedMilpResult: {
          "A бүтээгдэхүүн": 3,
          "B бүтээгдэхүүн": 2,
          "Хавтан зүсэлтийн тест бүтээгдэхүүн": 3,
          "C үлдэгдэл ашиглах бүтээгдэхүүн": 3,
          totalProfit: 390,
        },
        constraints: [
          "120A + 60B <= 480 минут",
          "A + 2B <= 7 ширхэг материал",
          "0 <= A <= 4, 0 <= B <= 4",
        ],
        expectedCuttingReport: {
          sheet: "2м x 1м = 2м², нийт 3 хавтан нөөцтэй",
          part: "1.2м x 0.4м, бүтээгдэхүүн бүрт 2 ширхэг, хаягдал 10%",
          cuttingPartSize: "1.26м x 0.42м",
          productQuantity: 3,
          requiredArea: 3.1752,
          wasteAllowanceArea: 0.2952,
          newSheetCount: 3,
          newSheetArea: 6,
          reuseCheck: {
            product: "C үлдэгдэл ашиглах бүтээгдэхүүн",
            part: "0.7м x 0.8м, 3 ширхэг",
            expected: "өмнөх хавтангийн үлдэгдлээс 3 ширхэг ашиглана",
            expectedNewSheetAreaForC: 0,
          },
        },
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("MILP small test seed failed:", error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
