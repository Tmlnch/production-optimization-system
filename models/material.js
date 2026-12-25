import mongoose from "mongoose";

const materialSchema = new mongoose.Schema(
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

    unit: {
      type: String,
      enum: ["кг", "литр", "ш", "метр", "м²", "м³"],
      required: true,
    },

    usageType: {
      type: String,
      enum: ["area", "length", "piece", "liquid", "solid"],
      default: "piece",
    },

    sheetLengthM: {
      type: Number,
      default: 0,
      min: 0,
    },

    sheetWidthM: {
      type: Number,
      default: 0,
      min: 0,
    },

    rollLengthM: {
      type: Number,
      default: 0,
      min: 0,
    },

    packageQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },

    dimensionLengthM: {
      type: Number,
      default: 0,
      min: 0,
    },

    dimensionWidthM: {
      type: Number,
      default: 0,
      min: 0,
    },

    dimensionThicknessM: {
      type: Number,
      default: 0,
      min: 0,
    },

    unitCost: {
      type: Number,
      default: 0,
      min: 0,
    },

    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    stockByCalendar: {
      type: [
        {
          calendarId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "calendar",
          },
          inputQuantity: {
            type: Number,
            default: 0,
            min: 0,
          },
          stock: {
            type: Number,
            default: 0,
            min: 0,
          },
        },
      ],
      default: [],
    },

  },
  { timestamps: true }
);

materialSchema.index({ userId: 1, createdAt: -1 });
materialSchema.index({ userId: 1, name: 1 });

export default mongoose.models.material ||
  mongoose.model("material", materialSchema);
