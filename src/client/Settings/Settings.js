import React, { Component } from "react";
import { IoClose, IoPeople } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { TextField } from "../Components/ui";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { UserAvatar } from "../Components/avatar";
import AvatarPicker, { AvatarCredits } from "../Components/AvatarPicker";
import { HostBadge } from "../People/HostBadge";
import "./Settings.css";

class Settings extends Component {
  static contextType = AppContext;

  constructor(props, context) {
    super(props, context);
    const { User } = context;
    this.state = { name: User.user || "", avatar: User.avatarPreset ? { preset: User.avatarPreset } : {}, saving: false, saved: false };
    this.seenUser = User;
  }

  componentDidMount() {
    this.context.socket.on("toast", this.stopSaving);
  }

  componentDidUpdate() {
    if (this.context.User !== this.seenUser) {
      this.seenUser = this.context.User;
      if (this.state.saving) {
        clearTimeout(this.savingTimer);
        this.setState({ saving: false, saved: true, avatar: this.context.User.avatarPreset ? { preset: this.context.User.avatarPreset } : {} });
      }
    }
  }

  componentWillUnmount() {
    clearTimeout(this.savingTimer);
    this.context.socket.off("toast", this.stopSaving);
  }

  stopSaving = () => {
    clearTimeout(this.savingTimer);
    this.setState({ saving: false });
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
    this.setState({ saving: true, saved: false });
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
    const { name, avatar, saving, saved } = this.state;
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

        {isHost && (
          <div className="se-group">
            <div className="se-row">
              <Text className="se-label">People</Text>
              <Button onClick={ctx.openPeople}><IoPeople /> Manage</Button>
            </div>
          </div>
        )}

        <div className="se-title">Edit profile</div>
        <div className="se-group se-edit">
          <TextField id="se-name" accessibilityLabel="Display name" placeholder="Display name" value={name} onChange={e => this.setState({ name: e.value, saved: false })} onKeyDown={e => e.key === "Enter" && this.save()} />
          <AvatarPicker value={avatar} onChange={avatar => this.setState({ avatar, saved: false })} />
          <div className="se-save">
            {saved && !this.changed() && <span className="se-saved" role="status">Saved</span>}
            <Button primary disabled={!canSave} onClick={this.save}>{saving ? "Saving..." : "Save"}</Button>
          </div>
        </div>
        <AvatarCredits className="se-credits" />
      </motion.div>
    );
  }
}

export default Settings;
