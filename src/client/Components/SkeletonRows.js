import React from "react";
import "./songrow.css";

// Fixed widths so rows look like real titles without jumping around between renders
const NAME_WIDTHS = [64, 48, 72, 56, 40, 68, 52, 60, 44];
const SUB_WIDTHS = [36, 44, 28, 40, 32, 24, 38, 30, 42];

const SkeletonRows = ({ count = 3, action = true }) => (
  <div className="sr-skeletons" aria-hidden="true">
    {Array.from({ length: count }, (_, i) => (
      <div className="sr sr-skeleton" key={i} style={{ "--sk-delay": `${i * 70}ms` }}>
        <div className="sr-art skeleton" />
        <div className="sr-info">
          <div className="sr-name"><span className="skeleton sr-line" style={{ width: `${NAME_WIDTHS[i % NAME_WIDTHS.length]}%` }} /></div>
          <div className="sr-sub"><span className="skeleton sr-line sr-line-sub" style={{ width: `${SUB_WIDTHS[i % SUB_WIDTHS.length]}%` }} /></div>
        </div>
        {action && <div className="sr-add"><span className="skeleton sr-dot" /></div>}
      </div>
    ))}
  </div>
);

export default SkeletonRows;
