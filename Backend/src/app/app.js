import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import authRoutes from "../routes/auth.routes.js";
import userRoutes from "../routes/user.routes.js";
import adminRoutes from "../routes/admin.routes.js";
import teamRoutes from "../routes/team.routes.js";
import projectRoutes from "../routes/project.routes.js";
import taskRoutes from "../routes/task.routes.js";
import notificationRoutes from "../routes/notification.routes.js";
import mediaRoutes from "../routes/media.routes.js";
import imagekitRoutes from "../routes/imagekit.routes.js";
import invitationRoutes from "../routes/invitation.routes.js";
import fileRoutes from "../routes/file.routes.js";
import messageRoutes from "../routes/message.routes.js";
import channelRoutes from "../routes/channel.routes.js";
import meetingRoutes from "../routes/meeting.routes.js";
import integrationRoutes from "../routes/integration.routes.js";
import { helmet } from "../middlewares/helmet.middleware.js";
import {
  notFoundHandler,
  errorHandler,
} from "../middlewares/error.middleware.js";
import { isOriginAllowed } from "../utils/origin.util.js";

// 1. Initialize Express App
const app = express();

// Configure trust proxy (SEC-10) and remove framework fingerprint
app.set("trust proxy", 1);
app.disable("x-powered-by");

// 2. Middlewares
app.use(helmet());

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;

    // Allow no-Origin clients and same-origin/configured frontends only.
    if (isOriginAllowed(origin, req)) {
      return callback(null, {
        origin: true,
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "X-Requested-With",
          "Accept",
        ],
      });
    }

    const corsError = new Error(`CORS blocked for origin: ${origin}`);
    corsError.statusCode = 403;
    return callback(corsError);
  })
);
app.use(express.json({ limit: process.env.BODY_LIMIT || "10mb" }));
app.use(express.urlencoded({ extended: true, limit: process.env.BODY_LIMIT || "10mb" }));
app.use(cookieParser());

// 3. API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/team", teamRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/imagekit", imagekitRoutes);
app.use("/api/invitations", invitationRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/channels", channelRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/integrations", integrationRoutes);

// 4. Test & Health Check Routes
app.get("/", (req, res) => {
  res.send("ZYRA API (by CloudAgentra) is running!");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "healthy",
    message: "Server is running smoothly",
    timestamp: new Date().toISOString(),
  });
});

// 5. Centralized Error Handling Middlewares (Must be last)
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
