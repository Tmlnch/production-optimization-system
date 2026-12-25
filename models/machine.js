import mongoose from "mongoose";

const machineSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    availableTime: {
      type: Number,
      default: 8,
      min: 0,
      max: 24,
    },

    parallelUnits: {
      type: Number,
      default: 1,
      min: 1,
    },

    costPerHour: {
      type: Number,
      default: 0,
      min: 0,
    },

    advancedCost: {
      type: Boolean,
      default: false,
    },

    equipmentPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    electricityPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    powerKw: {
      type: Number,
      default: 0,
      min: 0,
    },

    maintenanceCost: {
      type: Number,
      default: 0,
      min: 0,
    },

    lifetimeHours: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

machineSchema.index({ userId: 1, createdAt: -1 });
machineSchema.index({ userId: 1, name: 1 });

export default mongoose.models.machine ||
  mongoose.model("machine", machineSchema);
