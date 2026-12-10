import React from "react";

// White card so phone cameras read the QR; the SVG comes from our own server
export const JoinCard = ({ qrSvg, label, large = false }) => (
  <div className={`sp-join ${large ? "sp-join-large" : ""}`}>
    <div className="sp-join-label">{label}</div>
    <div className="sp-qr" dangerouslySetInnerHTML={{ __html: qrSvg }} />
  </div>
);

export const JoinUrl = ({ url, large = false }) => <div className={`sp-url ${large ? "sp-url-large" : ""}`}>{url}</div>;
