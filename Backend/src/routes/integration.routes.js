import express from "express";
import {
  getIntegrationStatus,
  disconnectGoogleCalendar,
} from "../controllers/integration.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.use(protect);

router.get("/status", getIntegrationStatus);
router.post("/google-calendar/disconnect", disconnectGoogleCalendar);

export default router;
