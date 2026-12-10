import { IoHome, IoLibrary, IoSearch, IoTime } from "react-icons/io5";
import React from "react";
import "./chrome.css";

const TABS = [
  { label: "Home", icon: IoHome },
  { label: "Search", icon: IoSearch },
  { label: "Library", icon: IoLibrary },
  { label: "History", icon: IoTime }
];

const TabBar = ({ tab, onChange, hidden }) => (
  <nav className={`tb ${hidden ? "tb-hidden" : ""}`} aria-label="Main">
    {TABS.map(({ label, icon: Icon }, index) => (
      <button
        key={label}
        type="button"
        className={`tb-item ${index === tab ? "tb-on" : ""}`}
        aria-current={index === tab ? "page" : undefined}
        onClick={() => onChange(index)}
      >
        <Icon />
        <span>{label}</span>
      </button>
    ))}
  </nav>
);

export default TabBar;
