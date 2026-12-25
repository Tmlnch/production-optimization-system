import mongoose from "mongoose";

const routingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: "user",
    },

    name: {
      type: String,
      required: true, // ж: "Сандал үйлдвэрлэл"
    },

    steps: [
      {
        order: Number, // дараалал

        processId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "process",
        },

        processName: String, // ж: "Зүсэх"

        machineId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "machine",
        },

        laborId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "labor",
        },

        setupTime: {
          type: Number,
          default: 0,
          min: 0,
        },

        duration: Number, // минут / ширхэг
      },
    ],
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.routing ||
  mongoose.model("routing", routingSchema);
