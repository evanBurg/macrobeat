import React, { Component } from "react";
import { IoClose } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { UserAvatar } from "../Components/avatar";
import { lastHost } from "../Components/permissions";
import { motion } from "motion/react";
import { AppContext } from "../AppContext";
import { HostBadge } from "./HostBadge";
import { sortPeople, lastSeenText } from "./peopleList";
import { ScrollLock, overlay } from "../Components/motion";
import "./People.css";

// Hosts only: see everyone who has joined, change roles, kick and unban
class People extends Component {
  static contextType = AppContext;

  state = { people: [], status: "loading", confirming: null };

  unmounted = false;

  load = async () => {
    try {
      const response = await fetch("/api/users", { headers: { "x-macrobeat-user": this.context.userID } });
      if (!response.ok) throw new Error(`Users ${response.status}`);
      const people = await response.json();
      if (!this.unmounted) this.setState({ people, status: "ready" });
    } catch {
      if (!this.unmounted && !this.state.people.length) this.setState({ status: "error" });
    }
  };

  onPresence = () => this.refresh();

  refresh = (wait = 150) => {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.load, wait);
  };

  componentDidMount() {
    this.load();
    this.context.socket.on("presence", this.onPresence);
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearTimeout(this.timer);
    this.context.socket.off("presence", this.onPresence);
  }

  act = (event, payload) => {
    this.context.socket.emit(event, payload);
    this.setState({ confirming: null });
    // Not every action broadcasts presence, so look again either way
    this.refresh(350);
  };

  renderPerson(person) {
    const { userID } = this.context;
    const { people, confirming } = this.state;
    const me = person.id === userID;
    const host = person.role === "host";
    const protectedHost = host && lastHost(people, person.id);

    return (
      <div className={`pp-row ${person.banned ? "pp-banned" : ""}`} key={person.id}>
        <div className="pp-avatar">
          <UserAvatar profile id={person.id} name={person.name} version={person.avatarVersion} size={44} />
          {person.online && <i className="pp-dot" title="Online" />}
        </div>
        <div className="pp-info">
          <div className="pp-name">
            {person.name}
            {me && <span className="pp-you"> (you)</span>}
            {host && <HostBadge />}
            {person.banned && <span className="pp-tag">Banned</span>}
          </div>
          <div className="pp-sub">{person.online ? "Here now" : lastSeenText(person.lastSeen)}</div>
          {protectedHost && me && <div className="pp-note">You're the only host, so you can't step down.</div>}
        </div>
        <div className="pp-actions">
          {confirming === person.id ? (
            <>
              <span className="pp-ask">Remove {person.name}?</span>
              <Button onClick={() => this.setState({ confirming: null })}>Cancel</Button>
              <Button className="pp-danger" onClick={() => this.act("kickuser", { userId: person.id })}>Kick</Button>
            </>
          ) : person.banned ? (
            <Button onClick={() => this.act("user:unban", { userId: person.id })}>Unban</Button>
          ) : (
            <>
              <Button disabled={protectedHost} onClick={() => this.act("user:setRole", { userId: person.id, role: host ? "user" : "host" })}>
                {host ? "Remove host" : "Make host"}
              </Button>
              {!me && <Button onClick={() => this.setState({ confirming: person.id })}>Kick</Button>}
            </>
          )}
        </div>
      </div>
    );
  }

  render() {
    const { people, status } = this.state;
    const sorted = sortPeople([...people]);
    const online = sorted.filter(person => person.online && !person.banned);
    const others = sorted.filter(person => !person.online || person.banned);

    return (
      <motion.div {...overlay().panel} className="pp">
        <ScrollLock />
        <button type="button" className="se-close" aria-label="Close people" onClick={this.props.close}>
          <IoClose />
        </button>
        <Header className="pp-title">People</Header>
        {status === "loading" && <div className="pp-wait"><span className="spinner" /></div>}
        {status === "error" && (
          <div className="pp-wait">
            <Text>Couldn't load the list.</Text>
            <Button onClick={this.load}>Retry</Button>
          </div>
        )}
        {status === "ready" && (
          <div className="se-group">
            {online.length > 0 && <div className="pp-section">Online · {online.length}</div>}
            {online.map(person => this.renderPerson(person))}
            {others.length > 0 && <div className="pp-section">Offline</div>}
            {others.map(person => this.renderPerson(person))}
          </div>
        )}
      </motion.div>
    );
  }
}

export default People;
