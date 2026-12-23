import mongoose from "mongoose";

const channelAuditLogSchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    channelId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Channel",
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    time: {
      type: Date,
      default: Date.now,
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

channelAuditLogSchema.index({ channelId: 1, time: -1 });
channelAuditLogSchema.index({ adminId: 1, time: -1 });

const ChannelAuditLogModel = mongoose.model("ChannelAuditLog", channelAuditLogSchema);

export default ChannelAuditLogModel;
