import React from "react";
import "./songrow.css";

const SkeletonRows = ({ count = 3 }) => (
  <div aria-hidden="true">
    {Array.from({ length: count }, (_, i) => (
      <div className="sr sr-skeleton" key={i}>
        <div className="sr-art skeleton" />
        <div className="sr-info">
          <div className="skeleton sr-line" style={{ width: `${60 - i * 8}%` }} />
          <div className="skeleton sr-line sr-line-sub" style={{ width: `${38 + i * 6}%` }} />
        </div>
      </div>
    ))}
  </div>
);

export default SkeletonRows;
