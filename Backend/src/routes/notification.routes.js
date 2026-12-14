import express from "express";
import {
  getNotifications,
  getMemberPersonalizedLogs,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  dismissNotification,
} from "../controllers/notification.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(protect);

router.get("/", getNotifications);
router.get("/logs", getMemberPersonalizedLogs);
router.patch("/read-all", markAllNotificationsAsRead);
router.patch("/:id/read", markNotificationAsRead);
router.delete("/:id", dismissNotification);

export default router;
