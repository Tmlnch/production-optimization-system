import mongoose from "mongoose";

const processSchema = new mongoose.Schema(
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

    defaultMachineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "machine",
    },

    defaultLaborId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "labor",
    },
  },
  { timestamps: true }
);

processSchema.index({ userId: 1, createdAt: -1 });
processSchema.index({ userId: 1, name: 1 });

export default mongoose.models.process ||
  mongoose.model("process", processSchema);
