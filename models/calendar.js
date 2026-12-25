import mongoose from "mongoose";

const shiftBreakSchema = new mongoose.Schema(
  {
    startTime: {
      type: String,
      default: "13:00",
      trim: true,
    },
  },
  { _id: false }
);

const calendarSchema = new mongoose.Schema(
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

    startDate: {
      type: String,
      required: true,
      trim: true,
    },

    endDate: {
      type: String,
      required: true,
      trim: true,
    },

    shiftHours: {
      type: Number,
      required: true,
      default: 8,
      min: 1,
      max: 12,
    },

    shiftCount: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 4,
    },

    shiftStartTime: {
      type: String,
      default: "09:00",
      trim: true,
    },

    breakStartTime: {
      type: String,
      default: "13:00",
      trim: true,
    },

    breakAfterMinutes: {
      type: Number,
      default: 240,
      min: 0,
      max: 720,
    },

    shiftBreaks: {
      type: [shiftBreakSchema],
      default: [],
    },

    breakDurationMinutes: {
      type: Number,
      default: 60,
      min: 0,
      max: 240,
    },

    workingDays: {
      type: Number,
      required: true,
      default: 22,
      min: 0,
      max: 366,
    },

    weekendDays: {
      type: [Number],
      default: [0, 6],
    },

    customHolidays: {
      type: [String],
      default: [],
    },

    customHolidayCount: {
      type: Number,
      default: 0,
      min: 0,
      max: 366,
    },
  },
  { timestamps: true }
);

calendarSchema.index({ userId: 1, startDate: 1, endDate: 1 });
calendarSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.models.calendar ||
  mongoose.model("calendar", calendarSchema);
