import React from "react";
import { BRAND } from "../../constants/branding.js";

/**
 * Shared UI Component: BrandLoader
 * Layer: shared/components/ui/
 * Responsibility: Single source for every route/page loading state. Renders the
 * authored CloudAgentra loader SVG as-is; its own SMIL timeline drives the
 * animation, so no CSS animation is applied here.
 */
export const BrandLoader = ({ className = "" }) => {
  const hasDimensions = /\b(?:w|h|size)-/.test(className);
  const sizeClasses = hasDimensions ? "" : "w-16 h-16 sm:w-20 sm:h-20";

  return (
    <img
      src={BRAND.PRODUCT_LOGO_LOADING}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${sizeClasses} object-contain shrink-0 select-none ${className}`.trim()}
    />
  );
};

export default BrandLoader;
