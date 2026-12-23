import mongoose from "mongoose";

const meetingSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Meeting title is required"],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
    status: {
      type: String,
      enum: ["scheduled", "cancelled", "completed"],
      default: "scheduled",
    },
    date: {
      type: String,
      required: [true, "Meeting date (YYYY-MM-DD) is required"],
      trim: true,
    },
    startTime: {
      type: String,
      required: [true, "Start time (HH:mm) is required"],
      trim: true,
    },
    endTime: {
      type: String,
      required: [true, "End time (HH:mm) is required"],
      trim: true,
    },
    timezone: {
      type: String,
      default: "Asia/Kolkata",
      trim: true,
    },
    meetLink: {
      type: String,
      required: [true, "Google Meet link is required"],
      trim: true,
    },
    googleEventId: {
      type: String,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    attendees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    notifyAllMembers: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

meetingSchema.set("toJSON", {
  virtuals: true,
  transform: (doc, ret) => {
    ret.id = ret._id;
    return ret;
  },
});

meetingSchema.index({ date: 1, createdBy: 1 });
meetingSchema.index({ date: 1, attendees: 1 });
meetingSchema.index({ notifyAllMembers: 1, date: 1 });
meetingSchema.index({ projectId: 1, date: 1, startTime: 1 });

const MeetingModel = mongoose.model("Meeting", meetingSchema);

export default MeetingModel;
