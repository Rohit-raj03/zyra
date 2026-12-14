import React from "react";

/**
 * Shared UI Component: ThinScrollbar
 * Layer: shared/components/ui/
 * Responsibility: Scrollable container using the standardized 4px .thin-scrollbar utility.
 */
export const ThinScrollbar = ({
  as = "div",
  className = "",
  children,
  ...props
}) => {
  const Component = as;
  return (
    <Component className={`thin-scrollbar overflow-y-auto ${className}`} {...props}>
      {children}
    </Component>
  );
};

export default ThinScrollbar;
