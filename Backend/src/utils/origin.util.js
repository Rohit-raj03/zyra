import config from "../config/config.js";

const isProductionEnv = () =>
  process.env.NODE_ENV === "production" || config?.NODE_ENV === "production";

const stripTrailingSlashes = (value = "") =>
  String(value || "").trim().replace(/\/+$/, "");

/**
 * Parse a comma-separated origin list into normalized origin strings.
 */
export const parseOrigins = (raw) =>
  String(raw || "")
    .split(",")
    .map((origin) => stripTrailingSlashes(origin))
    .filter(Boolean);

/**
 * Origins explicitly trusted by the deployment configuration.
 */
export const getConfiguredOrigins = () => {
  const origins = [
    ...parseOrigins(config?.CLIENT_URL),
    ...parseOrigins(config?.CORS_ORIGINS),
    ...(!isProductionEnv() ? parseOrigins(config?.LOCAL_CLIENT_URL) : []),
  ];

  return [...new Set(origins.map((origin) => origin.toLowerCase()))];
};

/**
 * Resolve the public host of the current request, accounting for Render/Vercel proxies.
 */
export const getRequestHost = (req) => {
  const rawHost = req?.headers?.["x-forwarded-host"] || req?.headers?.host || "";
  return String(rawHost).split(",")[0].trim().toLowerCase();
};

/**
 * Allow no-Origin requests and Origins that either match the current request host
 * or one of the explicitly configured frontend origins.
 */
export const isOriginAllowed = (origin, req) => {
  if (!origin) return true;

  const normalizedOrigin = stripTrailingSlashes(origin).toLowerCase();
  if (!normalizedOrigin) return false;

  if (getConfiguredOrigins().includes(normalizedOrigin)) return true;

  const requestHost = getRequestHost(req);
  if (!requestHost) return false;

  try {
    const originUrl = new URL(normalizedOrigin);
    return originUrl.host.toLowerCase() === requestHost;
  } catch {
    return false;
  }
};

export default {
  parseOrigins,
  getConfiguredOrigins,
  getRequestHost,
  isOriginAllowed,
};
