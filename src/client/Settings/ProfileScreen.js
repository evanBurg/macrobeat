import React, { Component } from "react";
import { createPortal } from "react-dom";
import { IoClose } from "react-icons/io5";
import { motion } from "motion/react";
import { Header, Button } from "../Components/WrapperComponents";
import { TextField } from "../Components/ui";
import { AppContext } from "../AppContext";
import AvatarPicker, { AvatarCredits } from "../Components/AvatarPicker";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import "./Settings.css";

// Your face and name in one place: swipe the ring or upload a photo, change the name, then save
class ProfileScreen extends Component {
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
    this.props.close();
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

  avatarChanged() {
    const { avatar } = this.state;
    return !!avatar.icon || (!!avatar.preset && avatar.preset !== this.context.User.avatarPreset);
  }

  changed() {
    return this.state.name.trim() !== (this.context.User.user || "") || this.avatarChanged();
  }

  save = () => {
    const { userID, socket } = this.context;
    const { avatar } = this.state;
    const name = this.state.name.trim();
    if (!name || !this.changed() || this.state.saving) return;
    // Leaving the avatar out keeps it as it is
    const face = !this.avatarChanged() ? {} : avatar.icon ? { icon: avatar.icon } : { avatarPreset: avatar.preset };
    socket.emit("identify", { id: userID, username: name, ...face });
    this.setState({ saving: true, error: "" });
    this.savingTimer = setTimeout(this.stopSaving, 8000);
  };

  render() {
    const { name, avatar, saving, error } = this.state;

    // Portalled: Settings slides in with a transform, which would trap a fixed screen inside it
    return createPortal(
      <motion.div {...overlay().panel} className="se se-avatar">
        <ScrollLock />
        <BackClose onClose={this.props.close} />
        <button type="button" className="se-close" aria-label="Close edit profile" title="Close edit profile" onClick={this.props.close}>
          <IoClose />
        </button>
        <Header className="se-avatar-title">Edit profile</Header>
        <div className="se-avatar-ring">
          <AvatarPicker value={avatar} onChange={avatar => this.setState({ avatar, error: "" })} />
        </div>
        <div className="se-avatar-name">
          <label className="se-avatar-label" htmlFor="se-name">Display name</label>
          <TextField id="se-name" accessibilityLabel="Display name" placeholder="Display name" value={name} onChange={e => this.setState({ name: e.value, error: "" })} onKeyDown={e => e.key === "Enter" && this.save()} />
        </div>
        <div className="se-avatar-save">
          {error && <span className="se-error" role="alert">{error}</span>}
          <Button primary disabled={!name.trim() || !this.changed() || saving} onClick={this.save}>{saving ? "Saving..." : "Save"}</Button>
        </div>
        <AvatarCredits className="se-credits" />
      </motion.div>,
      document.body
    );
  }
}

export default ProfileScreen;
