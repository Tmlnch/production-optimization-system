import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    routingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "routing",
      required: true,
    },

    materials: [
      {
        materialId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "material",
        },
        processId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "process",
        },
        itemName: {
          type: String,
          trim: true,
          default: "",
        },
        lengthM: {
          type: Number,
          default: 0,
          min: 0,
        },
        widthM: {
          type: Number,
          default: 0,
          min: 0,
        },
        thicknessM: {
          type: Number,
          default: 0,
          min: 0,
        },
        pieceCount: {
          type: Number,
          default: 1,
          min: 0,
        },
        quantity: {
          type: Number,
          default: 0,
          min: 0,
        },
        wastePercent: {
          type: Number,
          default: 0,
          min: 0,
          max: 100,
        },
      },
    ],

    cost: {
      type: Number,
      default: 0,
    },

    price: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

export default mongoose.models.product ||
  mongoose.model("product", productSchema);
