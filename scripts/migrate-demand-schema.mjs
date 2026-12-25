import fs from "fs";
import mongoose from "mongoose";

import { getId, groupDemandDocuments } from "../lib/demandUtils.js";
import Demand from "../models/demand.js";

const dryRun = process.argv.includes("--dry-run");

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

const toObjectId = (value) => new mongoose.Types.ObjectId(getId(value));

async function main() {
  loadEnv();

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI not found in .env");
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const rawDemands = await Demand.collection.find({}).toArray();
  const groupedDemands = groupDemandDocuments(rawDemands);

  const payload = groupedDemands.map((group) => ({
    userId: toObjectId(group.userId),
    productId: toObjectId(group.productId),
    demandByCalendar: (group.demandByCalendar || []).map((row) => ({
      calendarId: toObjectId(row.calendarId),
      quantity: Number(row.quantity) || 0,
    })),
  }));

  console.log(
    JSON.stringify(
      {
        mode: dryRun ? "dry-run" : "write",
        legacyDocuments: rawDemands.length,
        migratedDocuments: payload.length,
        migratedRows: payload.reduce(
          (sum, demand) => sum + demand.demandByCalendar.length,
          0
        ),
      },
      null,
      2
    )
  );

  if (!dryRun) {
    await Demand.deleteMany({});

    if (payload.length > 0) {
      await Demand.insertMany(payload, { ordered: true });
    }

    console.log("Demand schema migration completed");
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error("Demand schema migration failed:", error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
