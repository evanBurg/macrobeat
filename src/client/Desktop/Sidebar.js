import React from "react";
import { TABS } from "../Components/TabBar";
import "./desktop.css";

// Chat lives in the right panel on wide screens
const CHAT = "Chat";

const Sidebar = ({ tab, onChange, badges = {}, hidden }) => (
  <nav className={`dt-side ${hidden ? "dt-hidden" : ""}`} aria-label="Main">
    <div className="dt-brand">Macrobeat</div>
    {TABS.map(({ label, icon: Icon }, index) => label !== CHAT && (
      <button
        key={label}
        type="button"
        className={`dt-tab ${index === tab ? "dt-tab-on" : ""}`}
        aria-current={index === tab ? "page" : undefined}
        title={label}
        onClick={() => onChange(index)}
      >
        <Icon />
        <span>{label}</span>
        {badges[index] > 0 && <i className="dt-badge" aria-label={`${badges[index]} unread`}>{badges[index] > 9 ? "9+" : badges[index]}</i>}
      </button>
    ))}
  </nav>
);

export default Sidebar;
