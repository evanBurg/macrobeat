import React, { Component } from "react";
import { TextField } from "../Components/ui";
import { Header, Button } from "../Components/WrapperComponents";
import { IoCamera } from "react-icons/io5";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { UserAvatar, avatarUrl } from "../Components/avatar";
import AvatarPicker, { AvatarCredits, loadAvatars } from "../Components/AvatarPicker";
import confetti from "./confetti-dark.svg";
import "./NewUser.css";

class NewUser extends Component {
  static contextType = AppContext;

  state = { name: "", avatar: {}, pickerOpen: false, touched: false, pending: false };

  // Any toast (an error from the server) ends the pending state so they can try again
  stopPending = () => {
    clearTimeout(this.pendingTimer);
    this.setState({ pending: false });
  };

  unmounted = false;

  // The server already gave this device a random face; find out which one it is
  findAssigned = async () => {
    try {
      const [{ avatars }, response] = await Promise.all([loadAvatars(), fetch(avatarUrl(this.context.userID))]);
      const found = avatars.find(a => response.url.endsWith(a.file));
      if (found && !this.unmounted) this.setState(state => (state.avatar.icon || state.avatar.preset ? null : { avatar: { preset: found.id, file: found.file, assigned: true } }));
    } catch {
      // the picture just shows as initials
    }
  };

  componentDidMount() {
    this.context.socket.on("toast", this.stopPending);
    this.findAssigned();
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearTimeout(this.pendingTimer);
    this.context.socket.off("toast", this.stopPending);
  }

  handleName = event => this.setState({ name: event.value });

  pick = avatar => this.setState({ avatar });

  // Sending nothing keeps the face the server picked
  identify = ctx => {
    const name = this.state.name.trim();
    const { avatar } = this.state;
    if (!name || this.state.pending) return this.setState({ touched: true });
    ctx.socket.emit("identify", {
      username: name,
      id: ctx.userID,
      ...(avatar.icon ? { icon: avatar.icon } : avatar.preset && !avatar.assigned ? { avatarPreset: avatar.preset } : {})
    });
    this.setState({ pending: true });
    this.pendingTimer = setTimeout(this.stopPending, 8000);
  };

  render() {
    const { name, avatar, pickerOpen, touched, pending } = this.state;
    const ctx = this.context;
    return (
      <motion.div
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -100, opacity: 0 }}
        className="nu"
        style={{ "--confetti": `url(${confetti})` }}
      >
        <Header className="nu-title">Welcome to Macrobeat!</Header>

        <button type="button" className="nu-avatar" aria-label="Choose your avatar" aria-expanded={pickerOpen} onClick={() => this.setState({ pickerOpen: !pickerOpen })}>
          <UserAvatar id={ctx.userID} name={name} size={112} src={avatar.icon || avatar.file} />
          <IoCamera className="nu-avatar-plus" />
        </button>
        <div className="nu-hint">{pickerOpen ? "Pick a face or upload your own" : "Tap to change your avatar"}</div>

        {pickerOpen && (
          <div className="nu-picker">
            <AvatarPicker value={avatar} onChange={this.pick} />
          </div>
        )}

        <div className="nu-field">
          <TextField
            id="name"
            onChange={this.handleName}
            onKeyDown={e => e.key === "Enter" && this.identify(ctx)}
            placeholder="Enter a display name..."
            value={name}
            invalid={touched && !name.trim()}
          />
          {touched && !name.trim() && (
            <div className="nu-error" role="alert">Enter a name to join</div>
          )}
        </div>

        <Button primary className="nu-submit" disabled={pending} onClick={() => this.identify(ctx)}>
          {pending ? "Joining..." : "Submit"}
        </Button>
        <AvatarCredits className="nu-credits" />
      </motion.div>
    );
  }
}

export default NewUser;
