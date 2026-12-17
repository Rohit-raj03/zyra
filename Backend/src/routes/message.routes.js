import express from "express";
import {
  getChannels,
  createChannel,
  updateChannel,
  addChannelMember,
  removeChannelMember,
  updateChannelMemberRole,
  getMessagesThread,
  sendMessage,
  toggleMuteThread,
  updateMessage,
  deleteMessage,
  toggleMessageReaction,
  markThreadRead,
  getConversationSummaries,
} from "../controllers/message.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(protect);

router.get("/channels", getChannels);
router.post("/channels", createChannel);
router.patch("/channels/:id", updateChannel);
router.post("/channels/:id/members", addChannelMember);
router.delete("/channels/:id/members/:memberId", removeChannelMember);
router.patch("/channels/:id/members/:memberId/role", updateChannelMemberRole);
router.get("/summaries", getConversationSummaries);
router.get("/thread", getMessagesThread);
router.post("/", sendMessage);
router.patch("/mute", toggleMuteThread);
router.patch("/read", markThreadRead);
router.patch("/:id", updateMessage);
router.delete("/:id", deleteMessage);
router.post("/:id/reaction", toggleMessageReaction);

export default router;
