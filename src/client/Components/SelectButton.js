import React, { useContext } from "react";
import { IoCheckmarkCircleOutline } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { ScopeContext } from "./SelectionScope";

// Starts picking with every song in the surrounding list already picked
const SelectButton = ({ className = "mb-button" }) => {
  const ctx = useContext(AppContext);
  const scope = useContext(ScopeContext);
  const empty = !scope || scope.songs.length === 0;
  return (
    <button type="button" className={className} disabled={empty} onClick={() => ctx.selection.start(scope)}>
      <IoCheckmarkCircleOutline /> Select
    </button>
  );
};

export default SelectButton;
