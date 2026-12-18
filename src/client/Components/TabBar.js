import { IoChatbubbles, IoHome, IoLibrary, IoSearch, IoTime } from "react-icons/io5";
import React from "react";
import "./chrome.css";

export const TABS = [
  { label: "Home", icon: IoHome },
  { label: "Search", icon: IoSearch },
  { label: "Library", icon: IoLibrary },
  { label: "Chat", icon: IoChatbubbles },
  { label: "History", icon: IoTime }
];

const TabBar = ({ tab, onChange, hidden, badges = {} }) => (
  <nav className={`tb ${hidden ? "tb-hidden" : ""}`} aria-label="Main">
    {TABS.map(({ label, icon: Icon }, index) => (
      <button
        key={label}
        type="button"
        className={`tb-item ${index === tab ? "tb-on" : ""}`}
        aria-current={index === tab ? "page" : undefined}
        onClick={() => onChange(index)}
      >
        <span className="tb-icon">
          <Icon />
          {badges[index] > 0 && <i className="tb-badge" aria-label={`${badges[index]} unread`}>{badges[index] > 9 ? "9+" : badges[index]}</i>}
        </span>
        <span>{label}</span>
      </button>
    ))}
  </nav>
);

export default TabBar;
