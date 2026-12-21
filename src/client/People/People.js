import React, { Component } from "react";
import { IoClose, IoChevronForward, IoShieldCheckmark, IoShieldOutline, IoHandLeft, IoTrash, IoLockOpen, IoGitMerge, IoArrowDown } from "react-icons/io5";
import { Header, Text, Button } from "../Components/WrapperComponents";
import { UserAvatar } from "../Components/avatar";
import { lastHost } from "../Components/permissions";
import Sheet from "../Components/Sheet";
import { motion, AnimatePresence } from "motion/react";
import { AppContext } from "../AppContext";
import { HostBadge } from "./HostBadge";
import { groupPeople, lastSeenText, mergeTargets } from "./peopleList";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import "../Components/overlays.css";
import "./People.css";

const Action = ({ icon: Icon, title, hint, danger, onClick }) => (
  <button type="button" className={`cm-item ${danger ? "pp-act-danger" : ""}`} onClick={onClick}>
    <span className="cm-icon"><Icon /></span>
    <span className="pp-act-text">
      <span className="pp-act-title">{title}</span>
      {hint && <span className="pp-act-hint">{hint}</span>}
    </span>
  </button>
);

const CONFIRM = {
  kick: { verb: "Kick", event: "kickuser", text: "They're banned from the party until you unban them." },
  remove: { verb: "Remove", event: "user:remove", text: "They disappear from this list and can join again as someone new. Their chat and plays stay." }
};

// Hosts only: see everyone who has joined; tap someone to change their role, kick, unban or remove them
class People extends Component {
  static contextType = AppContext;

  state = { people: [], status: "loading", selected: null, confirming: null, merging: false, mergeInto: null };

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

  close = () => this.setState({ selected: null, confirming: null, merging: false, mergeInto: null });

  act = (event, payload) => {
    this.context.socket.emit(event, payload);
    this.close();
    // Not every action broadcasts presence, so look again either way
    this.refresh(350);
  };

  renderIdentity(person) {
    return (
      <>
        <span className="pp-avatar">
          <UserAvatar profile id={person.id} name={person.name} version={person.avatarVersion} size={44} />
          {person.online && <i className="pp-dot" title="Online" />}
        </span>
        <span className="pp-info">
          <span className="pp-name">
            <span className="pp-name-text">{person.name}</span>
            {person.id === this.context.userID && <span className="pp-you">(you)</span>}
            {person.role === "host" && !person.banned && <HostBadge />}
          </span>
          <span className="pp-sub">{person.online ? "Here now" : lastSeenText(person.lastSeen)}</span>
        </span>
      </>
    );
  }

  renderPerson(person, onClick = () => this.setState({ selected: person.id, confirming: null })) {
    return (
      <button type="button" className={`pp-row ${person.banned ? "pp-banned" : ""}`} key={person.id} onClick={onClick}>
        {this.renderIdentity(person)}
        <IoChevronForward className="pp-chev" />
      </button>
    );
  }

  renderMerge(person) {
    const into = this.state.people.find(p => p.id === this.state.mergeInto);
    if (!into) {
      return (
        <div className="pp-merge">
          <Text className="pp-confirm-text">Who is {person.name} really? Pick the profile to keep.</Text>
          <div className="pp-merge-list">{mergeTargets(this.state.people, person).map(p => this.renderPerson(p, () => this.setState({ mergeInto: p.id })))}</div>
          <Button onClick={() => this.setState({ merging: false })}>Cancel</Button>
        </div>
      );
    }
    const becomesHost = person.role === "host" && into.role !== "host";
    return (
      <div className="pp-confirm">
        <div className="pp-confirm-title">Merge these two?</div>
        <div className="pp-merge-pair">
          <div className="pp-merge-side">{this.renderIdentity(person)}</div>
          <IoArrowDown className="pp-merge-arrow" />
          <div className="pp-merge-side">{this.renderIdentity(into)}</div>
        </div>
        <Text className="pp-confirm-text">
          The bottom profile stays and gets the top one's songs, plays, playlists and chats. Their phones switch over by themselves.{becomesHost && ` ${into.name} becomes a host.`} You can't undo this.
        </Text>
        <div className="pp-confirm-buttons">
          <Button onClick={() => this.setState({ mergeInto: null })}>Back</Button>
          <Button className="pp-danger" onClick={() => this.act("user:merge", { fromId: person.id, intoId: into.id })}>Merge</Button>
        </div>
      </div>
    );
  }

  renderActions(person) {
    if (this.state.merging) return this.renderMerge(person);
    const me = person.id === this.context.userID;
    const host = person.role === "host";
    const protectedHost = host && lastHost(this.state.people, person.id);
    const confirm = CONFIRM[this.state.confirming];

    if (confirm) {
      return (
        <div className="pp-confirm">
          <div className="pp-confirm-title">{confirm.verb} {person.name}?</div>
          <Text className="pp-confirm-text">{confirm.text}</Text>
          <div className="pp-confirm-buttons">
            <Button onClick={() => this.setState({ confirming: null })}>Cancel</Button>
            <Button className="pp-danger" onClick={() => this.act(confirm.event, { userId: person.id })}>{confirm.verb}</Button>
          </div>
        </div>
      );
    }

    return (
      <div className="pp-actions">
        {person.banned ? (
          <Action icon={IoLockOpen} title="Unban" hint="Let them back into the party" onClick={() => this.act("user:unban", { userId: person.id })} />
        ) : protectedHost ? (
          <div className="pp-note">{me ? "You're" : "They're"} the only host, so {me ? "you" : "they"} can't step down.</div>
        ) : (
          <Action
            icon={host ? IoShieldOutline : IoShieldCheckmark}
            title={host ? "Remove host" : "Make host"}
            hint={host ? "Back to a regular guest" : "Can skip, seek, kick and change settings"}
            onClick={() => this.act("user:setRole", { userId: person.id, role: host ? "user" : "host" })}
          />
        )}
        {!person.banned && mergeTargets(this.state.people, person).length > 0 && (
          <Action icon={IoGitMerge} title="Merge into someone" hint="For when the same person shows up twice" onClick={() => this.setState({ merging: true })} />
        )}
        {!me && !person.banned && <Action icon={IoHandLeft} title="Kick" hint="Ban them until you unban them" danger onClick={() => this.setState({ confirming: "kick" })} />}
        {!me && !protectedHost && <Action icon={IoTrash} title="Remove" hint="Take them off this list; they can rejoin as someone new" danger onClick={() => this.setState({ confirming: "remove" })} />}
      </div>
    );
  }

  render() {
    const { people, status, selected } = this.state;
    const person = selected && people.find(p => p.id === selected);

    return (
      <motion.div {...overlay().panel} className="pp">
        <ScrollLock />
        <BackClose onClose={this.props.close} />
        <button type="button" className="se-close" aria-label="Close people" title="Close people" onClick={this.props.close}>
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
        {status === "ready" && groupPeople(people).map(group => (
          <div className="se-group pp-group" key={group.key}>
            <div className="pp-section">{group.title} · {group.people.length}</div>
            {group.people.map(p => this.renderPerson(p))}
          </div>
        ))}
        <AnimatePresence>
          {person && (
            <Sheet title={person.name} onClose={this.close} className="pp-sheet">
              <div className="pp-sheet-head">
                <UserAvatar profile id={person.id} name={person.name} version={person.avatarVersion} size={64} />
                <div>
                  <div className="pp-sheet-tags">
                    {person.role === "host" && !person.banned && <HostBadge />}
                    {person.banned && <span className="pp-tag">Banned</span>}
                  </div>
                  <div className="pp-sub">{person.online ? "Here now" : lastSeenText(person.lastSeen)}</div>
                </div>
              </div>
              {this.renderActions(person)}
            </Sheet>
          )}
        </AnimatePresence>
      </motion.div>
    );
  }
}

export default People;
