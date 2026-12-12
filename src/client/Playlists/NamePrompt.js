import React, { useState } from "react";
import Sheet from "../Components/Sheet";
import { TextField } from "../Components/ui";

// Asks for a playlist name
const NamePrompt = ({ title = "New playlist", action = "Create", initial = "", onSubmit, onClose }) => {
  const [name, setName] = useState(initial);
  const ready = name.trim().length > 0;
  const submit = () => ready && onSubmit(name.trim());

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="pl-prompt">
        <TextField id="pl-name" accessibilityLabel="Playlist name" placeholder="Playlist name" value={name} onChange={e => setName(e.value.slice(0, 60))} onKeyDown={e => e.key === "Enter" && submit()} />
        <button type="button" className="mb-button mb-button-primary" disabled={!ready} onClick={submit}>{action}</button>
      </div>
    </Sheet>
  );
};

export default NamePrompt;
