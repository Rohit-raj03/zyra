/**
 * Format standardized authenticated user payload for login, register, and invitation acceptance.
 */
export const formatAuthResponse = (
  user,
  accessToken,
  message = undefined
) => ({
  success: true,
  ...(message ? { message } : {}),
  token: accessToken,
  accessToken,
  user: {
    id: user._id,
    _id: user._id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    jobTitle: user.jobTitle,
    jobDescription: user.jobDescription,
    responsibility: user.responsibility,
    department: user.department,
    avatar: user.avatar,
    phone: user.phone,
    bio: user.bio,
    location: user.location,
    timezone: user.timezone,
    twoFactorEnabled: user.twoFactorEnabled,
    isEmailVerified: user.isEmailVerified,
    isGoogleCalendarConnected: Boolean(user.googleRefreshToken),
    passwordChangedAt: user.passwordChangedAt || null,
    notificationPreferences: user.notificationPreferences || {
      assignedTasks: true,
      weeklyDigest: true,
      directMessages: true,
      projectMilestones: false,
    },
    mutedConversations: Array.isArray(user.mutedConversations) ? user.mutedConversations : [],
    lastActive: user.lastActive || null,
    createdAt: user.createdAt || null,
  },
});

export default formatAuthResponse;
