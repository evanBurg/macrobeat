import React, { Component } from "react";
import { createPortal } from "react-dom";
import { IoClose } from "react-icons/io5";
import { motion } from "motion/react";
import { Header, Button } from "../Components/WrapperComponents";
import { AppContext } from "../AppContext";
import AvatarPicker, { AvatarCredits } from "../Components/AvatarPicker";
import { ScrollLock, overlay } from "../Components/motion";
import "./Settings.css";

// Changing your face on its own screen: swipe the ring, or upload a photo, then save
class AvatarScreen extends Component {
  static contextType = AppContext;

  constructor(props, context) {
    super(props, context);
    const { User } = context;
    this.state = { avatar: User.avatarPreset ? { preset: User.avatarPreset } : {}, saving: false, error: "" };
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
    this.context.notify("Avatar saved");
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

  changed() {
    const { avatar } = this.state;
    return !!avatar.icon || (!!avatar.preset && avatar.preset !== this.context.User.avatarPreset);
  }

  save = () => {
    const { User, userID, socket } = this.context;
    const { avatar } = this.state;
    if (!this.changed() || this.state.saving) return;
    socket.emit("identify", { id: userID, username: User.user, ...(avatar.icon ? { icon: avatar.icon } : { avatarPreset: avatar.preset }) });
    this.setState({ saving: true, error: "" });
    this.savingTimer = setTimeout(this.stopSaving, 8000);
  };

  render() {
    const { avatar, saving, error } = this.state;

    // Portalled: Settings slides in with a transform, which would trap a fixed screen inside it
    return createPortal(
      <motion.div {...overlay().panel} className="se se-avatar">
        <ScrollLock />
        <button type="button" className="se-close" aria-label="Close avatar" onClick={this.props.close}>
          <IoClose />
        </button>
        <Header className="se-avatar-title">Your avatar</Header>
        <div className="se-avatar-ring">
          <AvatarPicker value={avatar} onChange={avatar => this.setState({ avatar, error: "" })} />
        </div>
        <div className="se-avatar-save">
          {error && <span className="se-error" role="alert">{error}</span>}
          <Button primary disabled={!this.changed() || saving} onClick={this.save}>{saving ? "Saving..." : "Save avatar"}</Button>
        </div>
        <AvatarCredits className="se-credits" />
      </motion.div>,
      document.body
    );
  }
}

export default AvatarScreen;
