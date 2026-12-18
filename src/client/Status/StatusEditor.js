import React, { Component } from "react";
import { AnimatePresence } from "motion/react";
import { IoBrush, IoClose } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { Button } from "../Components/WrapperComponents";
import { TextField } from "../Components/ui";
import Sheet from "../Components/Sheet";
import DrawingPad from "../Components/DrawingPad";
import DrawingView from "../Components/DrawingView";
import { formatTime } from "../Components/time";
import { STATUS_MAX, charLength, clipStatus, isActive } from "./statusTools";
import "./status.css";

// "Your status" in settings: a line of text, a doodle, or both, visible for 12 hours
class StatusEditor extends Component {
  static contextType = AppContext;

  constructor(props, context) {
    super(props, context);
    const current = isActive(context.statuses[context.userID]) ? context.statuses[context.userID] : null;
    this.state = { text: current ? current.text : "", drawing: current ? current.drawing : null, padOpen: false, draft: null, saving: false };
  }

  componentDidMount() {
    this.context.socket.on("status:changed", this.changed);
    this.context.socket.on("toast", this.failed);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
    this.context.socket.off("status:changed", this.changed);
    this.context.socket.off("toast", this.failed);
  }

  changed = ({ userId, status }) => {
    if (userId !== this.context.userID || !this.state.saving) return;
    clearTimeout(this.timer);
    this.setState({ saving: false });
    this.context.notify(status ? "Status updated" : "Status cleared");
  };

  failed = ({ type }) => {
    if (type !== "info" && this.state.saving) this.setState({ saving: false });
  };

  send = (event, payload) => {
    this.context.socket.emit(event, payload);
    this.setState({ saving: true });
    this.timer = setTimeout(() => this.setState({ saving: false }), 6000);
  };

  save = () => {
    const { text, drawing } = this.state;
    this.send("status:set", { text: text.trim(), drawing });
  };

  clear = () => {
    this.setState({ text: "", drawing: null });
    this.send("status:clear", {});
  };

  render() {
    const { statuses, userID } = this.context;
    const { text, drawing, padOpen, draft, saving } = this.state;
    const current = isActive(statuses[userID]) ? statuses[userID] : null;
    const count = charLength(text);
    const level = count >= STATUS_MAX ? "st-count-full" : count >= STATUS_MAX - 5 ? "st-count-warn" : "";
    const canSave = (text.trim() || drawing) && !saving;

    return (
      <div className="se-group st-edit">
        <div className="st-field">
          <TextField id="se-status" accessibilityLabel="Your status" placeholder="What's up?" value={text} onChange={e => this.setState({ text: clipStatus(e.value) })} onKeyDown={e => e.key === "Enter" && canSave && this.save()} />
          <span className={`st-count ${level}`} aria-live="polite">{count}/{STATUS_MAX}</span>
        </div>

        {drawing ? (
          <div className="st-drawn">
            <button type="button" className="st-thumb" aria-label="Edit drawing" title="Edit drawing" onClick={() => this.setState({ padOpen: true, draft: drawing })}>
              <DrawingView drawing={drawing} label="Your status drawing" />
            </button>
            <button type="button" className="st-remove" aria-label="Remove drawing" title="Remove drawing" onClick={() => this.setState({ drawing: null })}><IoClose /></button>
          </div>
        ) : (
          <button type="button" className="st-add" onClick={() => this.setState({ padOpen: true, draft: null })}><IoBrush /> Add a drawing</button>
        )}

        {current && <span className="st-note">Showing until {formatTime(current.expiresAt)}</span>}

        <div className="st-actions st-save-row">
          {current && <Button disabled={saving} onClick={this.clear}>Clear</Button>}
          <Button primary disabled={!canSave} onClick={this.save}>{saving ? "Saving..." : "Save"}</Button>
        </div>

        <AnimatePresence>
          {padOpen && (
            <Sheet key="pad" title="Draw your status" onClose={() => this.setState({ padOpen: false })}>
              <div className="st-pad">
                <DrawingPad value={drawing} onChange={draft => this.setState({ draft })} />
                <div className="st-actions" style={{ marginTop: 12 }}>
                  <Button primary onClick={() => this.setState({ drawing: draft, padOpen: false })}>Done</Button>
                </div>
              </div>
            </Sheet>
          )}
        </AnimatePresence>
      </div>
    );
  }
}

export default StatusEditor;
