import { apiClient } from "../../../shared/api/apiClient.js";

const resolveParamsAndConfig = (paramsOrConfig, maybeConfig) => {
  if (maybeConfig && typeof maybeConfig === "object") {
    return { params: paramsOrConfig, config: maybeConfig };
  }
  if (
    paramsOrConfig &&
    typeof paramsOrConfig === "object" &&
    ("signal" in paramsOrConfig ||
      "headers" in paramsOrConfig ||
      "timeout" in paramsOrConfig)
  ) {
    return { params: undefined, config: paramsOrConfig };
  }
  return { params: paramsOrConfig, config: {} };
};

export const notificationService = {
  getNotifications: (paramsOrConfig, maybeConfig) => {
    const { params, config } = resolveParamsAndConfig(
      paramsOrConfig,
      maybeConfig
    );
    return apiClient.get("/notifications", params, config);
  },
  getPersonalizedLogs: (paramsOrConfig, maybeConfig) => {
    const { params, config } = resolveParamsAndConfig(
      paramsOrConfig,
      maybeConfig
    );
    return apiClient.get("/notifications/logs", params, config);
  },
  markAsRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllAsRead: () => apiClient.patch("/notifications/read-all"),
  dismissNotification: (id) => apiClient.delete(`/notifications/${id}`),
};

export default notificationService;
