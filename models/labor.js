import mongoose from "mongoose";

const laborMemberSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
    },

    availableTime: {
      type: Number,
      default: 8,
      min: 0,
      max: 24,
    },

    hourlyRate: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const laborSchema = new mongoose.Schema(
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

    laborType: {
      type: String,
      enum: ["worker", "team"],
      default: "worker",
    },

    members: {
      type: [laborMemberSchema],
      default: [],
    },

    availableTime: {
      type: Number,
      default: 8,
      min: 0,
    },

    hourlyRate: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

laborSchema.index({ userId: 1, createdAt: -1 });
laborSchema.index({ userId: 1, name: 1 });

export default mongoose.models.labor ||
  mongoose.model("labor", laborSchema);
