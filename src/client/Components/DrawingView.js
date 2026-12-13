import React from "react";
import { BRUSH, PALETTE, shapeOf, strokePath } from "./drawing";
import "./drawingpad.css";

export const Strokes = ({ strokes }) =>
  strokes.map((stroke, i) => (
    <path
      key={i}
      d={strokePath(stroke)}
      fill="none"
      stroke={PALETTE[stroke.c] || PALETTE[0]}
      strokeWidth={BRUSH[stroke.s] || BRUSH[2]}
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  ));

// A drawing as vector lines, so it stays sharp at any size
const DrawingView = ({ drawing, className = "", label = "Drawing" }) => {
  if (!drawing || !Array.isArray(drawing.strokes)) return null;
  const { w, h } = shapeOf(drawing);
  return (
    <svg className={`dv ${className}`} viewBox={`0 0 ${w} ${h}`} style={{ aspectRatio: `${w} / ${h}` }} shapeRendering="crispEdges" role="img" aria-label={label}>
      <Strokes strokes={drawing.strokes} />
    </svg>
  );
};

export default DrawingView;
