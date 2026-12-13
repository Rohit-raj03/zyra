/**
 * Centralized Brand Identity Constants
 *
 * Strict separation of product vs. authentication/parent company identity:
 * - Product / Main App Identity: ZYRA (https://zyra.cloudagentra.com/)
 * - Authentication & Parent Company Identity: CloudAgentra (https://cloudagentra.com/)
 */
export const BRAND = Object.freeze({
  // Main Application (Product) Identity
  PRODUCT_NAME: "ZYRA",
  PRODUCT_TAGLINE: "Project & Team Workspace",
  PRODUCT_DESCRIPTION:
    "ZYRA is a collaborative project management, task tracking, and team execution workspace by CloudAgentra.",
  PRODUCT_URL: "https://zyra.cloudagentra.com/",
  PRODUCT_DOMAIN: "zyra.cloudagentra.com",
  PRODUCT_LOGO_PATH: "/CloudAgentraLogo.svg",
  PRODUCT_LOGO_LOADING: "/cloudagentraloader.svg",
  PRODUCT_ATTRIBUTION: "ZYRA — A product by CloudAgentra",
  PRODUCT_SHORT_ATTRIBUTION: "A product by CloudAgentra",

  // Parent Company & Authentication Identity
  COMPANY_NAME: "CloudAgentra",
  COMPANY_URL: "https://cloudagentra.com/",
  COMPANY_DOMAIN: "cloudagentra.com",
  AUTH_LOGO_PATH: "/CloudAgentraLogo.svg",
  AUTH_FOOTER: "Powered by CloudAgentra",
  SUPPORT_EMAIL: "support@cloudagentra.com",
  COPYRIGHT_OWNER: "CloudAgentra",
});

export default BRAND;
