import React from "react";
import PartyQR from "../Components/PartyQR";

export const JoinCard = ({ url, label, large = false }) => (
  <div className={`sp-join ${large ? "sp-join-large" : ""}`}>
    <div className="sp-join-label">{label}</div>
    <div className="sp-qr">
      <PartyQR url={url} />
    </div>
  </div>
);

export const JoinUrl = ({ url, large = false }) => <div className={`sp-url ${large ? "sp-url-large" : ""}`}>{url}</div>;
