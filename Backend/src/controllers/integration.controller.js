import UserModel from "../models/user.model.js";
import { asyncHandler } from "../utils/appError.util.js";

/**
 * @desc    Get integration connection status for the authenticated user
 * @route   GET /api/integrations/status
 * @access  Private
 */
export const getIntegrationStatus = asyncHandler(async (req, res) => {
  const user = await UserModel.findById(req.user._id)
    .select("googleRefreshToken")
    .lean();

  return res.status(200).json({
    success: true,
    googleCalendar: Boolean(user?.googleRefreshToken),
  });
});

/**
 * @desc    Disconnect Google Calendar for the authenticated user
 * @route   POST /api/integrations/google-calendar/disconnect
 * @access  Private
 */
export const disconnectGoogleCalendar = asyncHandler(async (req, res) => {
  await UserModel.findByIdAndUpdate(req.user._id, {
    $set: { googleRefreshToken: "" },
  });

  return res.status(200).json({
    success: true,
    googleCalendar: false,
    message: "Google Calendar disconnected.",
  });
});

export default {
  getIntegrationStatus,
  disconnectGoogleCalendar,
};
