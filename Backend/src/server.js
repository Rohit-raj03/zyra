import http from "node:http";
import mongoose from "mongoose";
import app from "./app/app.js";
import config, { validateConfig } from "./config/config.js";
import connectDB from "./config/db.js";
import { verifyTransporter } from "./services/email/email.service.js";
import { initSocketServer, closeSocketServer } from "./socket/socket.service.js";

let httpServer = null;
let isShuttingDown = false;

const shutdown = async (signal, exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[${signal}] Graceful shutdown initiated...`);

  try {
    await closeSocketServer();
    if (httpServer) {
      await new Promise((resolve) => {
        httpServer.close(() => resolve());
      });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    console.log("Server and database connections closed cleanly.");
  } catch (err) {
    console.error("Error during graceful shutdown:", err.message);
    exitCode = 1;
  } finally {
    process.exit(exitCode);
  }
};

process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("SIGTERM", () => shutdown("SIGTERM", 0));
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled Promise Rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
  shutdown("uncaughtException", 1);
});

const startServer = async () => {
  try {
    validateConfig();
    await connectDB();

    // Diagnostic email provider connection check during startup
    verifyTransporter()
      .then((res) => {
        const tag = res?.provider ? `Email:${res.provider}` : "Email";
        if (res.connected) {
          console.log(`[${tag}] ${res.message}`);
        } else {
          console.warn(`[${tag} Diagnostic] ${res.message}`);
        }
      })
      .catch((err) => {
        console.warn(`[Email Diagnostic] Connection check failed: ${err.message}`);
      });

    httpServer = http.createServer(app);
    // Render / proxy keep-alive alignment
    httpServer.keepAliveTimeout = 65000;
    httpServer.headersTimeout = 66000;

    initSocketServer(httpServer);

    httpServer.listen(config.PORT, () => {
      console.log(`Server running on: http://localhost:${config.PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
