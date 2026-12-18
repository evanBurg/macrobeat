import React, { useRef } from "react";
import { IoBrush, IoClose, IoHappyOutline, IoLockClosed, IoPaperPlane } from "react-icons/io5";
import DrawingView from "../Components/DrawingView";
import { MAX_CHARS, hasContent } from "./chatTools";

const Composer = ({ text, drawing, whisper, onText, onDraw, onClearDrawing, onWhisper, onClearWhisper, onReact, onSend }) => {
  const field = useRef(null);
  const ready = hasContent(text, drawing);

  const change = e => {
    onText(e.target.value.slice(0, MAX_CHARS));
    const el = field.current;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 110)}px`;
  };

  const send = () => {
    if (!ready) return;
    onSend();
    if (field.current) field.current.style.height = "auto";
  };

  return (
    <div className="ch-composer">
      {(whisper || drawing) && (
        <div className="ch-chips">
          {whisper && (
            <span className="ch-chip ch-chip-whisper">
              <IoLockClosed /> Whisper to {whisper.name || "Guest"}
              <button type="button" aria-label="Stop whispering" title="Stop whispering" onClick={onClearWhisper}><IoClose /></button>
            </span>
          )}
          {drawing && (
            <span className="ch-chip ch-chip-draw">
              <DrawingView className="ch-chip-thumb" drawing={drawing} label="Attached drawing" />
              <button type="button" aria-label="Remove drawing" title="Remove drawing" onClick={onClearDrawing}><IoClose /></button>
            </span>
          )}
        </div>
      )}
      <div className="ch-row">
        <button type="button" className={`ch-tool ${whisper ? "ch-tool-on" : ""}`} aria-label="Whisper to someone" title="Whisper to someone" onClick={onWhisper}><IoLockClosed /></button>
        <button type="button" className={`ch-tool ${drawing ? "ch-tool-on" : ""}`} aria-label="Draw" title="Draw" onClick={onDraw}><IoBrush /></button>
        <div className="ch-field">
          <textarea
            ref={field}
            rows={1}
            value={text}
            maxLength={MAX_CHARS}
            placeholder={whisper ? `Whisper to ${whisper.name || "Guest"}` : "Message the room"}
            aria-label="Message"
            onChange={change}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button type="button" className="ch-react" aria-label="Reactions and stickers" title="Reactions and stickers" onClick={onReact}><IoHappyOutline /></button>
          {text.length > MAX_CHARS - 80 && <span className={`ch-count ${text.length >= MAX_CHARS ? "ch-count-full" : ""}`}>{text.length}/{MAX_CHARS}</span>}
        </div>
        <button type="button" className="ch-send" aria-label="Send" title="Send" disabled={!ready} onClick={send}><IoPaperPlane /></button>
      </div>
    </div>
  );
};

export default Composer;
