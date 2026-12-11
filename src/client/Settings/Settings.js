import React, { Component } from "react";
import { IoClose, IoOptions, IoPeople, IoPencil, IoQrCode } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { TextField } from "../Components/ui";
import { motion, AnimatePresence } from "motion/react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import AvatarScreen from "./AvatarScreen";
import { HostBadge } from "../People/HostBadge";
import StatusEditor from "../Status/StatusEditor";
import { ScrollLock, overlay } from "../Components/motion";
import "./Settings.css";

class Settings extends Component {
  static contextType = AppContext;

  constructor(props, context) {
    super(props, context);
    const { User } = context;
    this.state = { name: User.user || "", avatarOpen: false, saving: false, error: "" };
    this.seenUser = User;
  }

  componentDidMount() {
    this.context.socket.on("toast", this.stopSaving);
  }

  // The server answers a save with a fresh init, so a new User while saving means it worked
  componentDidUpdate() {
    if (this.context.User === this.seenUser) return;
    this.seenUser = this.context.User;
    if (!this.state.saving) return;
    clearTimeout(this.savingTimer);
    this.context.notify("Profile saved");
    this.context.settingsOpen(false);
  }

  componentWillUnmount() {
    clearTimeout(this.savingTimer);
    this.context.socket.off("toast", this.stopSaving);
  }

  stopSaving = ({ message, type } = {}) => {
    if (type === "info") return;
    clearTimeout(this.savingTimer);
    if (this.state.saving) this.setState({ saving: false, error: message || "Couldn't save. Try again" });
  };

  save = () => {
    const { userID, socket } = this.context;
    const name = this.state.name.trim();
    if (!name || this.state.saving) return;
    // A name alone keeps the avatar as it is
    socket.emit("identify", { id: userID, username: name });
    this.setState({ saving: true, error: "" });
    this.savingTimer = setTimeout(this.stopSaving, 8000);
  };

  changed() {
    return this.state.name.trim() !== (this.context.User.user || "");
  }

  render() {
    const ctx = this.context;
    const { User, isHost } = ctx;
    const { name, avatarOpen, saving, error } = this.state;
    const canSave = !!name.trim() && this.changed() && !saving;

    return (
      <motion.div {...overlay().panel} className="se">
        <ScrollLock />
        <button type="button" className="se-close" aria-label="Close settings" onClick={() => ctx.settingsOpen(false)}>
          <IoClose />
        </button>
        <div className="se-profile">
          <button type="button" className="se-face" aria-label="Change your avatar" onClick={() => this.setState({ avatarOpen: true })}>
            <UserAvatar id={User.id} name={User.user} version={User.avatarVersion} size={96} />
            <span className="se-face-edit"><IoPencil /></span>
          </button>
          <Header className="se-name">{User.user || "Settings"}</Header>
          {isHost ? <HostBadge /> : <Text>Guest</Text>}
        </div>

        <div className="se-group">
          <div className="se-row">
            <Text className="se-label">Join code</Text>
            <Button onClick={ctx.openJoinQr}><IoQrCode /> Show QR</Button>
          </div>
          {isHost && (
            <div className="se-row">
              <Text className="se-label">People</Text>
              <Button onClick={ctx.openPeople}><IoPeople /> Manage</Button>
            </div>
          )}
          {isHost && (
            <div className="se-row">
              <Text className="se-label">Party settings</Text>
              <Button onClick={ctx.openPartySettings}><IoOptions /> Manage</Button>
            </div>
          )}
        </div>

        <div className="se-title">Your status</div>
        <StatusEditor />

        <div className="se-title">Display name</div>
        <div className="se-group se-edit">
          <TextField id="se-name" accessibilityLabel="Display name" placeholder="Display name" value={name} onChange={e => this.setState({ name: e.value, error: "" })} onKeyDown={e => e.key === "Enter" && this.save()} />
          <div className="se-save">
            {error && <span className="se-error" role="alert">{error}</span>}
            <Button primary disabled={!canSave} onClick={this.save}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </div>
        <AnimatePresence>
          {avatarOpen && <AvatarScreen key="avatar" close={() => this.setState({ avatarOpen: false })} />}
        </AnimatePresence>
      </motion.div>
    );
  }
}

export default Settings;
