import { IoChevronBack, IoChevronForward } from "react-icons/io5";
import React from "react";
import { useDragScroll } from "./useDragScroll";
import "./scrollrow.css";

// A sideways row that mice can drag, wheel and page with arrow buttons
const ScrollRow = ({ className = "", children, ...props }) => {
  const { ref, atStart, atEnd, page } = useDragScroll();
  return (
    <div className="dsr">
      <div ref={ref} className={`dsr-row ${className}`} {...props}>{children}</div>
      {!atStart && (
        <button type="button" className="dsr-arrow dsr-prev" tabIndex={-1} aria-label="Scroll left" title="Scroll left" onClick={() => page(-1)}>
          <IoChevronBack />
        </button>
      )}
      {!atEnd && (
        <button type="button" className="dsr-arrow dsr-next" tabIndex={-1} aria-label="Scroll right" title="Scroll right" onClick={() => page(1)}>
          <IoChevronForward />
        </button>
      )}
    </div>
  );
};

export default ScrollRow;
