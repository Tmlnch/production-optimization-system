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
  const models = [
    ["calendars", Calendar],
    ["machines", Machine],
    ["labors", Labor],
    ["materials", Material],
    ["processes", Process],
    ["routings", Routing],
    ["products", Product],
    ["demands", Demand],
    ["productionPlans", ProductionPlan],
  ];

  const deleted = {};

  for (const [label, Model] of models) {
    const result = await Model.deleteMany({ userId });
    deleted[label] = result.deletedCount || 0;
  }

  console.log("Factory data reset completed");
  console.log(
    JSON.stringify(
      {
        userId: USER_ID,
        deleted,
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Factory data reset failed:", error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
