import express from "express";
import {
  getMeetings,
  createMeeting,
  updateMeeting,
  deleteMeeting,
  startDirectCall,
} from "../controllers/meeting.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(protect);

router.route("/").get(getMeetings).post(createMeeting);
router.post("/direct-call", startDirectCall);
router.route("/:id").patch(updateMeeting).delete(deleteMeeting);

export default router;
