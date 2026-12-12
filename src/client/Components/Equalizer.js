import React from "react";
import "./widgets.css";

const Equalizer = ({ active = true, size = 16 }) => (
  <span className={`eq ${active ? "" : "eq-paused"}`} style={{ height: size, width: size }} aria-hidden="true">
    <i /><i /><i />
  </span>
);

export default Equalizer;
