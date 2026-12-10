import React from "react";
import { IoMusicalNotes } from "react-icons/io5";
import Loader from "./Loader";
import "./ui.css";

export default ({ loading, icon: Icon = IoMusicalNotes, title = "Nothing here yet", hint, children }) => {
  if (loading) {
    return (
      <div className="mb-empty" style={{ border: 0, background: "none" }}>
        <Loader />
      </div>
    );
  }

  return (
    <div className="mb-empty">
      <Icon className="mb-empty-icon" />
      <div className="mb-empty-title">{title}</div>
      {hint && <div className="mb-empty-hint">{hint}</div>}
      {children}
    </div>
  );
};
