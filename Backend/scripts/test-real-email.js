import dotenv from "dotenv";
import { sendEmail, verifyTransporter } from "../src/services/email/email.service.js";
import { buildTaskCreatedEmail } from "../src/services/email/templates/task-notification.template.js";

dotenv.config();

const targetEmail = process.argv[2] || process.env.SMTP_EMAIL;

if (!targetEmail) {
  console.error("Usage: node scripts/test-real-email.js <recipient-email>");
  console.error("Or set SMTP_EMAIL in Backend/.env");
  process.exit(1);
}

const run = async () => {
  console.log("Verifying active email provider connection...");
  const verifyResult = await verifyTransporter();
  console.log("Verify result:", verifyResult);

  if (!verifyResult.connected) {
    console.error("Email provider is not connected. Aborting test send.");
    process.exit(1);
  }

  const email = buildTaskCreatedEmail({
    recipientName: "Zyra Team",
    task: {
      title: "Verify Redesigned ZYRA Email Templates",
      description: "Confirm responsive SaaS layout, PNG logo rendering, and plain-text fallback.",
      status: "IN_PROGRESS",
      priority: "HIGH",
      dueDate: new Date().toISOString(),
    },
    creatorName: "ZYRA System",
    project: { name: "ZYRA Core" },
    assigneeNames: ["Zyra Team"],
    taskLink: `${process.env.CLIENT_URL || "https://zyra.cloudagentra.com"}/tasks`,
  });

  console.log(`Sending test email to ${targetEmail}...`);
  const sendResult = await sendEmail({
    to: targetEmail,
    subject: email.subject,
    html: email.html,
    text: email.text,
  });

  console.log("Send result:", sendResult);
  process.exit(sendResult.success ? 0 : 1);
};

run().catch((err) => {
  console.error("Unexpected error:", err.message);
  process.exit(1);
});
