import { BRAND } from "../../../constants/branding.js";

/**
 * Single company logo asset used across all email templates.
 * Note: Gmail & Outlook block external .svg images in <img> tags;
 * ImageKit's `tr:f-png` transform delivers a crisp retina PNG automatically
 * from the exact same CloudAgentraLogo.svg asset without altering the mark.
 */
export const DEFAULT_LOGO_SVG_URL =
  "https://ik.imagekit.io/oyscf1yk1/logo's/CloudAgentraLogo.svg";

export const DEFAULT_LOGO_PNG_URL =
  "https://ik.imagekit.io/oyscf1yk1/tr:w-96,h-96,f-png/logo's/CloudAgentraLogo.svg";

export const DEFAULT_LOGO_URL = DEFAULT_LOGO_PNG_URL;

/**
 * Escape HTML special characters to prevent HTML/XSS injection in templates.
 */
export const escapeHtml = (unsafe) => {
  if (unsafe === null || unsafe === undefined) return "";
  return String(unsafe)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

/**
 * Fail-closed URL validation (only http/https or mailto allowed).
 */
export const sanitizeUrl = (url, fallback = "#") => {
  if (!url || typeof url !== "string") return fallback;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed
        .toString()
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }
    if (parsed.protocol === "mailto:") return url.trim();
    return fallback;
  } catch {
    return fallback;
  }
};

/**
 * Convert HTML email content into a readable plain-text fallback.
 * Strips hidden preheader blocks first so plain-text clients stay clean.
 */
export const htmlToPlainText = (html = "") => {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<div[^>]*data-preheader=["']true["'][^>]*>[\s\S]*?<\/div>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
    .replace(/<\/(p|div|h1|h2|h3|h4|tr|li|table)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&copy;/gi, "(c)")
    .replace(/&middot;/gi, "-")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
};

/**
 * Shared attribution footer for ZYRA workspace & CloudAgentra auth emails.
 */
export const renderEmailAttributionFooter = ({ isAuth = false } = {}) => {
  const year = new Date().getFullYear();
  const attributionLine = isAuth
    ? escapeHtml(BRAND.AUTH_EMAIL_ATTRIBUTION)
    : `${escapeHtml(BRAND.PRODUCT_NAME)} is a product by <a href="${escapeHtml(BRAND.COMPANY_URL)}" style="color: #475569; text-decoration: none; font-weight: 600;">${escapeHtml(BRAND.COMPANY_NAME)}</a>.`;

  return `
    <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
      <p style="margin: 0;">${attributionLine}</p>
      <p style="margin: 4px 0 0 0;">&copy; ${year} ${escapeHtml(BRAND.COPYRIGHT_OWNER)}. All rights reserved.</p>
    </div>
  `;
};

const EMAIL_FONT_STACK =
  "'Plus Jakarta Sans', 'Roboto', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

/**
 * Design system tokens aligned with ZYRA UI (#4361ee indigo-blue primary,
 * clean soft surfaces, unified 8px/10px border radii).
 */
export const BRAND_COLORS = Object.freeze({
  primary: "#3f96fd", // design.md --color-primary
  primaryDark: "#2b83eb", // design.md --color-primary-hover
  primaryLight: "#eff6ff", // design.md --color-primary-light
  primaryBorder: "#dbeafe", // design.md --color-primary-subtle
  accent: "#00c2ff", // design.md --color-accent-cyan
  accentLight: "#f0f9ff",
  // Surfaces
  surfacePage: "#f8fafc", // design.md --color-surface-page
  surfaceCard: "#ffffff", // design.md --color-surface-card
  surfaceSubtle: "#f1f5f9", // design.md --color-surface-subtle
  surfaceMuted: "#f8fafc", // design.md --color-surface-input
  // Borders & Dividers
  borderDefault: "#e2e8f0", // design.md --color-border-default
  borderSubtle: "#f1f5f9", // design.md --color-border-subtle
  borderHighlight: "#cbd5e1", // design.md --color-border-highlight
  line: "#cbd5e1",
  // Typography
  ink: "#0f172a",
  body: "#334155",
  muted: "#64748b",
  subtleText: "#94a3b8",
  // Semantic status
  success: "#10b981", // design.md --color-accent-emerald
  successBg: "#ecfdf5",
  successBorder: "#a7f3d0",
  warning: "#f59e0b", // design.md --color-accent-amber
  warningBg: "#fffbeb",
  warningBorder: "#fde68a",
  danger: "#f43f5e", // design.md --color-accent-rose
  dangerBg: "#fff1f2",
  dangerBorder: "#fecdd3",
});

export const BRAND_RADII = Object.freeze({
  card: "16px",
  innerCard: "12px",
  button: "8px",
  callout: "8px",
  pill: "9999px",
});

export const BRAND_BORDERS = Object.freeze({
  card: "1px solid #e2e8f0",
  subtle: "1px solid #f1f5f9",
  highlight: "1px solid #cbd5e1",
});

export const BRAND_BUTTON = Object.freeze({
  padding: "11px 22px",
  fontSize: "14px",
  fontWeight: "600",
  borderRadius: "8px",
});

/**
 * Shared CTA Button helper with clean 8px radius, high contrast, and Outlook fallback.
 */
export const renderPrimaryButton = ({ href, label, variant = "primary" }) => {
  const safeHref = sanitizeUrl(href, "#");
  const safeLabel = escapeHtml(label || "Open Workspace");

  const palette =
    variant === "neutral"
      ? { bg: "#4097fe", border: "#334155", color: "#ffffff" }
      : variant === "danger"
        ? { bg: "#e11d48", border: "#be123c", color: "#ffffff" }
        : {
            bg: BRAND_COLORS.primary,
            border: BRAND_COLORS.primaryDark,
            color: "#ffffff",
          };

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 28px auto 8px auto;">
      <tr>
        <td align="center" bgcolor="${palette.bg}" style="border-radius: 8px; background-color: ${palette.bg}; border: 1px solid ${palette.border};">
          <a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="display: inline-block; padding: 12px 28px; font-family: ${EMAIL_FONT_STACK}; font-size: 14px; font-weight: 700; color: ${palette.color}; text-decoration: none; border-radius: 8px; letter-spacing: 0.01em;">
            ${safeLabel} &rarr;
          </a>
        </td>
      </tr>
    </table>
  `;
};

/**
 * Shared Key-Value Metadata Card helper.
 */
export const renderKeyValueCard = ({ heading = "", rows = [] }) => {
  const validRows = rows.filter(Boolean);
  if (validRows.length === 0) return "";

  const rowsMarkup = validRows
    .map((row, idx) => {
      const isLast = idx === validRows.length - 1;
      const borderStyle = isLast
        ? ""
        : `border-bottom: 1px solid ${BRAND_COLORS.borderDefault};`;
      const valHtml = row.isHtml ? row.value : escapeHtml(row.value ?? "—");
      const valWeight = row.bold ? "700" : "500";
      return `
        <tr>
          <td style="padding: 11px 18px; font-size: 13px; color: ${BRAND_COLORS.muted}; font-weight: 500; width: 38%; vertical-align: middle; ${borderStyle}">${escapeHtml(row.label)}</td>
          <td style="padding: 11px 18px; font-size: 13px; color: ${BRAND_COLORS.ink}; font-weight: ${valWeight}; vertical-align: middle; ${borderStyle}">${valHtml}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: ${BRAND_COLORS.surfaceSubtle}; border-radius: 8px; border: 1px solid ${BRAND_COLORS.borderDefault}; margin: 20px 0 24px 0; border-collapse: separate; border-spacing: 0;">
      ${
        heading
          ? `<tr>
              <td colspan="2" style="padding: 12px 18px; font-size: 11px; color: ${BRAND_COLORS.muted}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; background-color: ${BRAND_COLORS.surfaceMuted}; border-bottom: 1px solid ${BRAND_COLORS.borderDefault}; border-radius: 8px 8px 0 0;">
                ${escapeHtml(heading)}
              </td>
            </tr>`
          : ""
      }
      ${rowsMarkup}
    </table>
  `;
};

/**
 * Shared Diff Comparison Table helper (for Project/Task/Account updates).
 */
export const renderChangesDiffTable = ({
  attributeHeader = "Field",
  rows = [],
  emptyMessage = "No meaningful changes detected.",
}) => {
  const validRows = rows.filter(
    (r) => r && (r.previous !== undefined || r.current !== undefined),
  );

  const rowsHtml = validRows
    .map((r, idx) => {
      const isLast = idx === validRows.length - 1;
      const borderStyle = isLast
        ? ""
        : `border-bottom: 1px solid ${BRAND_COLORS.borderDefault};`;
      const prevVal =
        r.previous === undefined || r.previous === null || r.previous === ""
          ? "—"
          : String(r.previous);
      const currVal =
        r.current === undefined || r.current === null || r.current === ""
          ? "—"
          : String(r.current);

      return `
        <tr>
          <td style="padding: 11px 14px; font-weight: 600; color: ${BRAND_COLORS.ink}; ${borderStyle}">${escapeHtml(r.label)}</td>
          <td style="padding: 11px 14px; color: ${BRAND_COLORS.muted}; text-decoration: line-through; ${borderStyle}">${escapeHtml(prevVal)}</td>
          <td style="padding: 11px 14px; font-weight: 600; color: ${BRAND_COLORS.primary}; background-color: ${BRAND_COLORS.primaryLight}; ${borderStyle}">${escapeHtml(currVal)}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 20px 0 24px 0; border: 1px solid ${BRAND_COLORS.borderDefault}; border-radius: 8px; border-collapse: separate; border-spacing: 0; font-size: 13px; text-align: left; overflow: hidden;">
      <thead>
        <tr style="background-color: ${BRAND_COLORS.surfaceMuted};">
          <th style="padding: 10px 14px; color: #475569; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid ${BRAND_COLORS.borderDefault}; width: 32%;">${escapeHtml(attributeHeader)}</th>
          <th style="padding: 10px 14px; color: #475569; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid ${BRAND_COLORS.borderDefault}; width: 34%;">Previous</th>
          <th style="padding: 10px 14px; color: ${BRAND_COLORS.primary}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid ${BRAND_COLORS.borderDefault}; width: 34%;">Updated To</th>
        </tr>
      </thead>
      <tbody>
        ${
          rowsHtml ||
          `<tr><td colspan="3" style="padding: 16px; color: ${BRAND_COLORS.muted}; text-align: center;">${escapeHtml(emptyMessage)}</td></tr>`
        }
      </tbody>
    </table>
  `;
};

/**
 * Shared Fallback Link Block (for Password Reset, Verification, Invitation).
 */
export const renderFallbackLinkBox = ({ url, expiryText = "" }) => {
  const safeUrl = sanitizeUrl(url, "#");
  return `
    <div style="margin-top: 24px; padding: 14px 16px; background-color: ${BRAND_COLORS.surfaceSubtle}; border: 1px solid ${BRAND_COLORS.borderDefault}; border-radius: 8px; text-align: center;">
      ${
        expiryText
          ? `<p style="margin: 0 0 8px 0; font-size: 12px; color: ${BRAND_COLORS.body};">${expiryText}</p>`
          : ""
      }
      <p style="margin: 0 0 6px 0; font-size: 11px; color: ${BRAND_COLORS.muted};">
        If the button above doesn&apos;t work, copy and paste this link into your browser:
      </p>
      <p style="margin: 0; font-size: 11px; word-break: break-all; line-height: 1.45;">
        <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color: ${BRAND_COLORS.primary}; text-decoration: underline;">${safeUrl}</a>
      </p>
    </div>
  `;
};

/**
 * Render a responsive, modern SaaS ZYRA HTML email shell.
 *
 * Design highlights:
 * - Soft #f4f6fb canvas with crisp white card (10px radius) & subtle border
 * - Clean left-aligned/centered hybrid header with brand pill badge & accent bar
 * - Inbox preheader snippet support for higher open clarity
 * - Unified #4361ee indigo-blue design tokens matching ZYRA web UI
 */
const PILL_TONES = {
  primary: { bg: BRAND_COLORS.primaryLight, color: BRAND_COLORS.primaryDark, border: BRAND_COLORS.primaryBorder },
  success: { bg: BRAND_COLORS.successBg, color: "#065f46", border: BRAND_COLORS.successBorder },
  warning: { bg: BRAND_COLORS.warningBg, color: "#92400e", border: BRAND_COLORS.warningBorder },
  danger: { bg: BRAND_COLORS.dangerBg, color: "#9f1239", border: BRAND_COLORS.dangerBorder },
  neutral: { bg: BRAND_COLORS.surfaceSubtle, color: BRAND_COLORS.body, border: BRAND_COLORS.borderDefault },
};

export const renderPillBadge = ({ label, tone = "primary" }) => {
  const palette = PILL_TONES[tone] || PILL_TONES.primary;
  return `<span style="display: inline-block; padding: 3px 11px; border-radius: ${BRAND_RADII.pill}; background-color: ${palette.bg}; color: ${palette.color}; border: 1px solid ${palette.border}; font-size: 12px; font-weight: 600;">${escapeHtml(label)}</span>`;
};

export const renderStatusCallout = ({ message, tone = "warning", title = "" }) => {
  const palette = PILL_TONES[tone] || PILL_TONES.warning;
  const titleHtml = title ? `<strong>${escapeHtml(title)}:</strong> ` : "";
  return `<div style="margin: 0 0 18px 0; padding: 12px 16px; background-color: ${palette.bg}; border: 1px solid ${palette.border}; border-radius: ${BRAND_RADII.callout}; font-size: 13px; color: ${palette.color}; line-height: 1.5;">${titleHtml}${message}</div>`;
};

export const renderDetailCard = ({ heading = "Details", rows = [] }) => {
  const validRows = rows.filter((r) => r && r.label && r.value !== undefined && r.value !== null && r.value !== "");
  if (validRows.length === 0) return "";
  const rowsHtml = validRows
    .map((r) => {
      const valueHtml = r.isHtml ? r.value : escapeHtml(r.value);
      return `<tr>
        <td style="padding: 7px 0; font-size: 13px; color: ${BRAND_COLORS.muted}; font-weight: 500; width: 120px; vertical-align: middle;">${escapeHtml(r.label)}</td>
        <td style="padding: 7px 10px; font-size: 13px; color: ${BRAND_COLORS.subtleText}; width: 20px; text-align: center; vertical-align: middle;">&rarr;</td>
        <td style="padding: 7px 0; font-size: 13px; color: ${BRAND_COLORS.ink}; font-weight: ${r.bold ? "700" : "500"}; vertical-align: middle;">${valueHtml}</td>
      </tr>`;
    })
    .join("");

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: ${BRAND_COLORS.surfacePage}; border: ${BRAND_BORDERS.card}; border-radius: ${BRAND_RADII.innerCard}; margin: 0 0 20px 0;">
    <tr>
      <td style="padding: 18px 22px;">
        <div style="font-size: 12px; font-weight: 700; color: ${BRAND_COLORS.body}; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 10px;">${escapeHtml(heading)}</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">${rowsHtml}</table>
      </td>
    </tr>
  </table>`;
};

export const renderButtonGroup = ({ buttons = [] }) => {
  const valid = buttons.filter((b) => b && b.href && b.label);
  if (valid.length === 0) return "";
  const cells = valid
    .map((b) => {
      const safeHref = sanitizeUrl(b.href, "#");
      const variant = b.variant || "primary";
      const bg = variant === "secondary" ? "#ffffff" : variant === "danger" ? BRAND_COLORS.danger : BRAND_COLORS.primary;
      const color = variant === "secondary" ? BRAND_COLORS.ink : "#ffffff";
      const border = variant === "secondary" ? BRAND_BORDERS.highlight : "none";
      const arrow = variant === "primary" ? " &rarr;" : "";
      return `<td class="zyra-btn-cell" style="padding: 0 6px;">
        <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="zyra-btn-link" style="display: inline-block; background-color: ${bg}; color: ${color}; text-decoration: none; padding: ${BRAND_BUTTON.padding}; border-radius: ${BRAND_BUTTON.borderRadius}; font-size: ${BRAND_BUTTON.fontSize}; font-weight: ${BRAND_BUTTON.fontWeight}; border: ${border};">${escapeHtml(b.label)}${arrow}</a>
      </td>`;
    })
    .join("");

  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin: 22px auto;"><tr>${cells}</tr></table>`;
};

export const buildEmailPayload = ({ subject, html, fallbackLinks = [] }) => {
  const linksText = (fallbackLinks || [])
    .filter((l) => l && l.url)
    .map((l) => `${l.label || "Link"}: ${l.url}`)
    .join("\n");
  const baseText = htmlToPlainText(html);
  return {
    subject,
    html,
    text: linksText ? `${baseText}\n\n${linksText}`.trim() : baseText,
  };
};

export const renderBaseEmailTemplate = ({
  title,
  subtitle = "",
  eyebrow = "",
  preheader = "",
  badge = null, // optional { label, tone: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' }
  bodyHtml,
  brandName = BRAND.PRODUCT_NAME,
  logoUrl = DEFAULT_LOGO_URL,
  footerNote = "",
  isAuth = false,
}) => {
  const safeBrand = escapeHtml(brandName || BRAND.PRODUCT_NAME);
  const safeTitle = escapeHtml(title || safeBrand);
  const safeSubtitle = subtitle ? escapeHtml(subtitle) : "";
  const safeEyebrow = eyebrow ? escapeHtml(eyebrow) : safeBrand;
  const safePreheader = escapeHtml(preheader || subtitle || title || "");
  const safeLogoUrl = sanitizeUrl(logoUrl, DEFAULT_LOGO_URL);
  const year = new Date().getFullYear();

  const attributionLine = isAuth
    ? escapeHtml(BRAND.AUTH_EMAIL_ATTRIBUTION)
    : `${escapeHtml(BRAND.PRODUCT_NAME)} is a product by ${escapeHtml(BRAND.COMPANY_NAME)}.`;

  const badgeToneMap = {
    primary: {
      bg: BRAND_COLORS.primaryLight,
      color: BRAND_COLORS.primary,
      border: BRAND_COLORS.primaryBorder,
    },
    success: {
      bg: BRAND_COLORS.successBg,
      color: BRAND_COLORS.success,
      border: BRAND_COLORS.successBorder,
    },
    warning: {
      bg: BRAND_COLORS.warningBg,
      color: BRAND_COLORS.warning,
      border: BRAND_COLORS.warningBorder,
    },
    danger: {
      bg: BRAND_COLORS.dangerBg,
      color: BRAND_COLORS.danger,
      border: BRAND_COLORS.dangerBorder,
    },
    neutral: {
      bg: BRAND_COLORS.surfaceMuted,
      color: BRAND_COLORS.muted,
      border: BRAND_COLORS.borderDefault,
    },
  };
  const badgeStyle = badge
    ? badgeToneMap[badge.tone] || badgeToneMap.primary
    : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${safeTitle}</title>
  <style>
    @media only screen and (max-width: 560px) {
      .zyra-header-cell { display: block !important; width: 100% !important; text-align: left !important; }
      .zyra-header-right { margin-top: 10px !important; text-align: left !important; }
      .zyra-btn-cell { display: block !important; width: 100% !important; padding: 5px 0 !important; }
      .zyra-btn-link { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: ${BRAND_COLORS.surfacePage}; font-family: ${EMAIL_FONT_STACK}; color: ${BRAND_COLORS.ink}; line-height: 1.6; -webkit-font-smoothing: antialiased;">
  <!-- Hidden Inbox Preheader -->
  <div data-preheader="true" style="display: none; max-height: 0; overflow: hidden; mso-hide: all; font-size: 1px; line-height: 1px; color: ${BRAND_COLORS.surfacePage}; opacity: 0;">
    ${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #eef4ff; padding: 32px 16px;">
    <tr>
      <td align="center">
        <!-- Main Email Card -->
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 600px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; border-collapse: separate; border-spacing: 0; overflow: hidden; box-shadow: 0 12px 32px -8px rgba(15, 23, 42, 0.08);">
          <!-- Shared Cloud Agentra Header -->
          <tr>
            <td style="padding: 20px 28px; border-bottom: 1px solid #f1f5f9; background-color: #ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" style="vertical-align: middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 10px;">
                          <img src="${safeLogoUrl}" alt="${escapeHtml(BRAND.COMPANY_NAME)} Logo" width="36" height="36" style="display: block; width: 36px; height: 36px; border-radius: 8px; object-fit: contain; border: 0; outline: none; text-decoration: none;" />
                        </td>
                        <td style="vertical-align: middle;">
                          <div style="font-size: 16px; font-weight: 700; color: #0f172a; line-height: 1.2;">${escapeHtml(BRAND.COMPANY_NAME)}</div>
                          <div style="font-size: 11px; font-weight: 500; color: #2563eb; line-height: 1.3;">Agentic AI for CloudOps</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align: middle;">
                    ${
                      badge && badgeStyle
                        ? `<span style="display: inline-block; padding: 4px 11px; border-radius: 9999px; background-color: ${badgeStyle.bg}; color: ${badgeStyle.color}; border: 1px solid ${badgeStyle.border}; font-size: 11px; font-weight: 700; letter-spacing: 0.02em;">${escapeHtml(badge.label)}</span>`
                        : `<span style="font-size: 11px; font-weight: 600; color: #64748b;">${escapeHtml(BRAND.PRODUCT_NAME)} Workspace</span>`
                    }
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Card Title Banner -->
          <tr>
            <td style="padding: 24px 28px 16px 28px; background-color: #ffffff;">
              <h1 style="margin: 0; font-size: 21px; font-weight: 700; color: #0f172a; letter-spacing: -0.02em; line-height: 1.3;">${safeTitle}</h1>
              ${
                safeSubtitle
                  ? `<p style="margin: 6px 0 0 0; font-size: 13.5px; color: #64748b; font-weight: 500; line-height: 1.5;">${safeSubtitle}</p>`
                  : ""
              }
            </td>
          </tr>

          <!-- Body Section -->
          <tr>
            <td style="padding: 8px 28px 28px 28px; font-size: 14px; color: ${BRAND_COLORS.body}; line-height: 1.65;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Shared Cloud Agentra Footer -->
          <tr>
            <td style="padding: 18px 28px; background-color: #f8fafc; border-top: 1px solid #f1f5f9; text-align: center;">
              <p style="margin: 0 0 6px 0; font-size: 12px; color: #64748b; line-height: 1.5;">
                ${footerNote ? `${escapeHtml(footerNote)} ` : ""}Need help? Contact
                <a href="mailto:${escapeHtml(BRAND.SUPPORT_EMAIL)}" style="color: #2563eb; text-decoration: none; font-weight: 500;">${escapeHtml(BRAND.SUPPORT_EMAIL)}</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #94a3b8;">
                &copy; ${year} ${escapeHtml(BRAND.COPYRIGHT_OWNER)} Inc. All rights reserved. ${attributionLine}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

export default {
  DEFAULT_LOGO_URL,
  DEFAULT_LOGO_SVG_URL,
  DEFAULT_LOGO_PNG_URL,
  BRAND_COLORS,
  escapeHtml,
  sanitizeUrl,
  htmlToPlainText,
  renderEmailAttributionFooter,
  renderPrimaryButton,
  renderKeyValueCard,
  renderChangesDiffTable,
  renderFallbackLinkBox,
  renderPillBadge,
  renderStatusCallout,
  renderDetailCard,
  renderButtonGroup,
  buildEmailPayload,
  renderBaseEmailTemplate,
};
