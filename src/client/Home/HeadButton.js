import React from "react";

// The small pill button at the right of a Home section header
const HeadButton = ({ icon: Icon, children, ...props }) => (
  <button type="button" className="hm-qr" {...props}>
    <Icon /> {children}
  </button>
);

export default HeadButton;
