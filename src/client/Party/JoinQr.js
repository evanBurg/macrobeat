import React, { Component } from "react";
import { IoClose } from "react-icons/io5";
import { motion } from "motion/react";
import PartyQR from "../Components/PartyQR";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import "./JoinQr.css";

// Shows the join code on a phone so a friend can scan it
class JoinQr extends Component {
  state = { party: null, failed: false };

  componentDidMount() {
    fetch("/api/party")
      .then(res => (res.ok ? res.json() : Promise.reject(new Error(`Party ${res.status}`))))
      .then(party => this.setState({ party }))
      .catch(() => this.setState({ failed: true }));
  }

  render() {
    const { close } = this.props;
    const { party, failed } = this.state;
    return (
      <motion.div className="jq" {...overlay().panel} onClick={close}>
        <ScrollLock />
        <BackClose onClose={close} />
        <button type="button" className="se-close" aria-label="Close join code" title="Close join code" onClick={close}>
          <IoClose />
        </button>
        <div className="jq-body">
          <div className="jq-title">{party?.name || "Macrobeat"}</div>
          <div className="jq-hint">Point a camera here to join</div>
          {party ? (
            <>
              <div className="jq-code" onClick={e => e.stopPropagation()}>
                <PartyQR url={party.joinUrl} />
              </div>
              <div className="jq-url">{party.joinUrl}</div>
              {party.friendlyUrl && <div className="jq-url jq-url-alt">{party.friendlyUrl}</div>}
            </>
          ) : (
            <div className="jq-wait">{failed ? "Couldn't load the join code" : <span className="spinner" />}</div>
          )}
        </div>
      </motion.div>
    );
  }
}

export default JoinQr;
