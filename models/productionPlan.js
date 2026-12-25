import mongoose from "mongoose";

const productionPlanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    calendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "calendar",
      required: true,
    },

    calendarName: {
      type: String,
      trim: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    algorithm: {
      type: String,
      enum: ["greedy", "soft", "fastest", "quickest", "milp"],
      required: true,
    },

    totalRevenue: {
      type: Number,
      default: 0,
    },

    totalCost: {
      type: Number,
      default: 0,
    },

    totalProfit: {
      type: Number,
      default: 0,
    },

    lostProfit: {
      type: Number,
      default: 0,
    },

    producedUnits: {
      type: Number,
      default: 0,
    },

    demandedUnits: {
      type: Number,
      default: 0,
    },

    bottleneck: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    status: {
      type: String,
      default: "ok",
    },

    capacityWarnings: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    plan: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    unmet: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    resourceUsage: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    cuttingReport: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    schedule: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

productionPlanSchema.index({ userId: 1, createdAt: -1 });
productionPlanSchema.index({ userId: 1, calendarId: 1, algorithm: 1 });

export default mongoose.models.productionPlan ||
  mongoose.model("productionPlan", productionPlanSchema);
