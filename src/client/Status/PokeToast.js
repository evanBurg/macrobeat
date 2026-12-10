import React, { useEffect } from "react";
import { UserAvatar } from "../Components/avatar";

const STAY_MS = 7000;

// Someone poked you: it wiggles in with a way to poke back
const PokeToast = ({ from, user, onBack, onClose }) => {
  useEffect(() => {
    navigator.vibrate?.([30, 40, 30]);
    const timer = setTimeout(onClose, STAY_MS);
    return () => clearTimeout(timer);
  }, [from, onClose]);

  const name = (user && user.name) || "Someone";

  return (
    <div className="pk" role="status">
      <UserAvatar id={from} name={name} version={user && user.avatarVersion} size={44} />
      <div className="pk-text">
        <span aria-hidden="true">👉 </span>
        <b>{name}</b> poked you
      </div>
      <button type="button" className="mb-button mb-button-primary" onClick={onBack}>Poke back</button>
    </div>
  );
};

export default PokeToast;
