import mongoose from "mongoose";

const taskLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        "TASK_CREATED",
        "TASK_STATUS_CHANGED",
        "TASK_PRIORITY_CHANGED",
        "TASK_ASSIGNED",
        "TASK_UPDATED",
        "SUBTASK_TOGGLED",
        "TASK_DELETED",
      ],
      default: "TASK_UPDATED",
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      required: true,
    },
    taskTitle: {
      type: String,
      required: true,
      trim: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    projectName: {
      type: String,
      default: "Individual Task",
      trim: true,
    },
    previousStatus: {
      type: String,
      default: "",
      trim: true,
    },
    newStatus: {
      type: String,
      default: "",
      trim: true,
    },
    previousPriority: {
      type: String,
      default: "",
      trim: true,
    },
    newPriority: {
      type: String,
      default: "",
      trim: true,
    },
    details: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    performedByName: {
      type: String,
      default: "Team Member",
      trim: true,
    },
    performedByEmail: {
      type: String,
      default: "",
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

taskLogSchema.index({ projectId: 1, timestamp: -1 });
taskLogSchema.index({ performedBy: 1, timestamp: -1 });
taskLogSchema.index({ taskId: 1, timestamp: -1 });
taskLogSchema.index({ timestamp: -1 });

const TaskLogModel = mongoose.model("TaskLog", taskLogSchema);

export default TaskLogModel;
