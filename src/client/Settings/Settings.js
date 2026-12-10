import React, { Component } from "react";
import { IoClose, IoOptions, IoPeople, IoQrCode } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { TextField } from "../Components/ui";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import AvatarPicker, { AvatarCredits } from "../Components/AvatarPicker";
import { HostBadge } from "../People/HostBadge";
import StatusEditor from "../Status/StatusEditor";
import "./Settings.css";

class Settings extends Component {
  static contextType = AppContext;

  constructor(props, context) {
    super(props, context);
    const { User } = context;
    this.state = { name: User.user || "", avatar: User.avatarPreset ? { preset: User.avatarPreset } : {}, saving: false, error: "" };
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
    const { User, userID, socket } = this.context;
    const { avatar } = this.state;
    const name = this.state.name.trim();
    if (!name || this.state.saving) return;
    socket.emit("identify", {
      id: userID,
      username: name,
      ...(avatar.icon ? { icon: avatar.icon } : avatar.preset && avatar.preset !== User.avatarPreset ? { avatarPreset: avatar.preset } : {})
    });
    this.setState({ saving: true, error: "" });
    this.savingTimer = setTimeout(this.stopSaving, 8000);
  };

  changed() {
    const { User } = this.context;
    const { name, avatar } = this.state;
    return name.trim() !== (User.user || "") || !!avatar.icon || (!!avatar.preset && avatar.preset !== User.avatarPreset);
  }

  render() {
    const ctx = this.context;
    const { User, isHost } = ctx;
    const { name, avatar, saving, error } = this.state;
    const preview = avatar.icon || avatar.file;
    const canSave = !!name.trim() && this.changed() && !saving;

    return (
      <motion.div
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -100, opacity: 0 }}
        className="se"
      >
        <button type="button" className="se-close" aria-label="Close settings" onClick={() => ctx.settingsOpen(false)}>
          <IoClose />
        </button>
        <div className="se-profile">
          <UserAvatar id={User.id} name={User.user} version={User.avatarVersion} src={preview} size={96} />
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

        <div className="se-title">Edit profile</div>
        <div className="se-group se-edit">
          <TextField id="se-name" accessibilityLabel="Display name" placeholder="Display name" value={name} onChange={e => this.setState({ name: e.value, error: "" })} onKeyDown={e => e.key === "Enter" && this.save()} />
          <AvatarPicker value={avatar} onChange={avatar => this.setState({ avatar, error: "" })} />
          <div className="se-save">
            {error && <span className="se-error" role="alert">{error}</span>}
            <Button primary disabled={!canSave} onClick={this.save}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </div>
        <AvatarCredits className="se-credits" />
        <p className="se-credits">Emoji: Blobmoji (Apache 2.0)</p>
      </motion.div>
    );
  }
}

export default Settings;
