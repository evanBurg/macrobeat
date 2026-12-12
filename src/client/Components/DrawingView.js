import React from "react";
import { BRUSH, HEIGHT, PALETTE, WIDTH, strokePath } from "./drawing";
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
const DrawingView = ({ drawing, className = "", label = "Drawing" }) =>
  drawing && Array.isArray(drawing.strokes) ? (
    <svg className={`dv ${className}`} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <Strokes strokes={drawing.strokes} />
    </svg>
  ) : null;

export default DrawingView;
