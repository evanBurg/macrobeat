import React, { Component } from "react";
import { TextField } from "../Components/ui";
import { Header, Button } from "../Components/WrapperComponents";
import { IoAddCircle, IoImage } from "react-icons/io5";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import confetti from "./confetti-dark.svg";
import "./NewUser.css";

class NewUser extends Component {
  static contextType = AppContext;

  constructor(props) {
    super(props);

    this.state = {
      name: "",
      image: null,
      touched: false,
      pending: false
    };
  }

  // Any toast (an error from the server) ends the pending state so they can try again
  stopPending = () => {
    clearTimeout(this.pendingTimer);
    this.setState({ pending: false });
  };

  fileInput = null;

  base64encode(file) {
    return new Promise((res, rej) => {
      var reader = new FileReader();
      reader.onloadend = function() {
        res(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  componentDidMount() {
    this.context.socket.on("toast", this.stopPending);
    this.fileInput = document.getElementById("image-input");
    const reactThis = this;
    this.fileInput.addEventListener("change", async function() {
      if (this.files && this.files[0]) {
        const base64 = await reactThis.base64encode(this.files[0]);
        reactThis.setState({
          image: base64
        });
      }
    });
    this.forceUpdate();
  }

  renderImage = () => {
    const { image } = this.state;
    return (
      <button
        type="button"
        className="nu-avatar"
        aria-label="Choose a picture"
        key={image ? "picked" : "empty"}
        style={image ? { backgroundImage: `url(${image})` } : null}
        onClick={this.fileInput ? () => this.fileInput.click() : undefined}
      >
        {!image && <IoImage className="nu-avatar-icon" />}
        <IoAddCircle className="nu-avatar-plus" />
      </button>
    );
  };

  componentWillUnmount() {
    clearTimeout(this.pendingTimer);
    this.context.socket.off("toast", this.stopPending);
  }

  handleName = event => {
    this.setState({
      name: event.value
    });
  };

  // The picture is optional; the server picks one when none is sent
  identify = ctx => {
    const name = this.state.name.trim();
    if (!name || this.state.pending) return this.setState({ touched: true });
    ctx.socket.emit("identify", {
      username: name,
      id: ctx.userID,
      ...(this.state.image ? { icon: this.state.image } : {})
    });
    this.setState({ pending: true });
    this.pendingTimer = setTimeout(this.stopPending, 8000);
  };

  render() {
    return (
      <motion.div
        initial={{ y: -100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -100, opacity: 0 }}
        className="nu"
        style={{ "--confetti": `url(${confetti})` }}
      >
        <Header className="nu-title">Welcome to Macrobeat!</Header>

        {this.renderImage()}

        <input id="image-input" type="file" accept="image/*" hidden />
        <div className="nu-hint">Add a photo (optional)</div>
        <div className="nu-field">
          <TextField
            id="name"
            onChange={this.handleName}
            onKeyDown={e => e.key === "Enter" && this.identify(this.context)}
            placeholder="Enter a display name..."
            value={this.state.name}
            invalid={this.state.touched && !this.state.name.trim()}
          />
          {this.state.touched && !this.state.name.trim() && (
            <div className="nu-error" role="alert">Enter a name to join</div>
          )}
        </div>

        <Button primary className="nu-submit" disabled={this.state.pending} onClick={() => this.identify(this.context)}>
          {this.state.pending ? "Joining..." : "Submit"}
        </Button>

      </motion.div>
    );
  }
}

export default NewUser;
