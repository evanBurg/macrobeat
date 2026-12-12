import React, { Component } from "react";
import { IoLink } from "react-icons/io5";
import { Button } from "../Components/WrapperComponents";

const SENDING_MS = 2000;

// A pasted link isn't searched for: the server works out what it is and queues it
class LinkCard extends Component {
  state = { sending: false };

  componentDidUpdate(prev) {
    if (prev.url !== this.props.url && this.state.sending) this.setState({ sending: false });
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  add = () => {
    this.props.onAdd(this.props.url);
    this.setState({ sending: true });
    this.timer = setTimeout(() => this.setState({ sending: false }), SENDING_MS);
  };

  render() {
    const { kind, url } = this.props;
    return (
      <div className="sx-link">
        <IoLink className="sx-link-icon" />
        <div className="sx-link-text">
          <div className="sx-link-title">Add from link</div>
          <div className="sx-link-kind">{kind.label}</div>
          <div className="sx-link-url">{url.trim()}</div>
        </div>
        {!kind.unsupported && <Button primary disabled={this.state.sending} onClick={this.add}>{this.state.sending ? "Adding..." : "Add to queue"}</Button>}
      </div>
    );
  }
}

export default LinkCard;
