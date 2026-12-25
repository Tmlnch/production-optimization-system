  import mongoose from "mongoose";

const getId = (value) => value?._id?.toString?.() || value?.toString?.() || "";

const demandCalendarSchema = new mongoose.Schema(
  {
    calendarId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "calendar",
      required: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  { _id: true, id: false }
);

const demandSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "product",
      required: true,
    },

    demandByCalendar: {
      type: [demandCalendarSchema],
      required: true,
      validate: [
        {
          validator(rows = []) {
            return Array.isArray(rows) && rows.length > 0;
          },
          message: "Календарийн эрэлт дор хаяж нэг мөртэй байна",
        },
        {
          validator(rows = []) {
            const calendarIds = rows.map((row) => getId(row.calendarId)).filter(Boolean);
            return calendarIds.length === new Set(calendarIds).size;
          },
          message: "Календар давхардаж болохгүй",
        },
      ],
    },
  },
  { timestamps: true }
);

demandSchema.index({ userId: 1, productId: 1 }, { unique: true });
demandSchema.index({ userId: 1, "demandByCalendar.calendarId": 1 });

export default mongoose.models.demand ||
  mongoose.model("demand", demandSchema);
