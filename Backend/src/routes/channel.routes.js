import express from "express";
import { protect } from "../middlewares/auth.middleware.js";
import { channelMessageRateLimiter } from "../middlewares/rateLimit.middleware.js";
import {
  createChannel,
  listMyChannels,
  getChannelDetails,
  updateChannelInfo,
  updateChannelSettings,
  deleteChannel,
  addChannelMembers,
  removeOrLeaveMember,
  changeMemberRole,
  requestToJoinChannel,
  listJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
  getChannelMessages,
  sendChannelMessage,
  softDeleteChannelMessage,
  markChannelRead,
  toggleChannelMute,
  getChannelAuditLogs,
} from "../controllers/channel.controller.js";

const router = express.Router();

router.use(protect);

router.post("/", createChannel);
router.get("/", listMyChannels);
router.get("/:id", getChannelDetails);
router.patch("/:id", updateChannelInfo);
router.patch("/:id/settings", updateChannelSettings);
router.delete("/:id", deleteChannel);

router.post("/:id/members", addChannelMembers);
router.delete("/:id/members/:userId", removeOrLeaveMember);
router.patch("/:id/members/:userId/role", changeMemberRole);

router.post("/:id/join-requests", requestToJoinChannel);
router.get("/:id/join-requests", listJoinRequests);
router.post("/:id/join-requests/:requestUserId/approve", approveJoinRequest);
router.post("/:id/join-requests/:requestUserId/reject", rejectJoinRequest);

router.get("/:id/messages", getChannelMessages);
router.post("/:id/messages", channelMessageRateLimiter, sendChannelMessage);
router.delete("/:id/messages/:messageId", softDeleteChannelMessage);

router.post("/:id/read", markChannelRead);
router.post("/:id/mute", toggleChannelMute);
router.get("/:id/audit-logs", getChannelAuditLogs);

export default router;
