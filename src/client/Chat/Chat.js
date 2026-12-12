import React, { Component } from "react";
import { AnimatePresence } from "motion/react";
import { IoArrowDown, IoChatbubbles, IoLockClosed } from "react-icons/io5";
import { AppContext } from "../AppContext";
import { PageHead } from "../Components/Page";
import Empty from "../Components/Empty";
import Sheet from "../Components/Sheet";
import DrawingPad from "../Components/DrawingPad";
import DrawingView from "../Components/DrawingView";
import { UserAvatar } from "../Components/avatar";
import { dayLabel } from "../Components/time";
import MessageGroup from "./MessageGroup";
import Composer from "./Composer";
import ReactionGrid from "../Reactions/ReactionGrid";
import { dayKeyOf, groupMessages, mergeMessages, removeMessage } from "./chatTools";
import "./chat.css";

const PAGE = 50;
const NEAR = 90;

const Skeleton = () => (
  <div className="ch-skeleton" aria-hidden="true">
    {[70, 45, 80, 55].map((w, i) => (
      <div className="ch-group" key={i}>
        <div className="skeleton ch-sk-avatar" />
        <div className="ch-col">
          <div className="skeleton ch-sk-line" style={{ width: 90 }} />
          <div className="skeleton ch-sk-bubble" style={{ width: `${w}%` }} />
        </div>
      </div>
    ))}
  </div>
);

// One room for everyone, with whispers mixed into the timeline for the two people involved
class Chat extends Component {
  static contextType = AppContext;

  state = {
    items: [],
    nextBefore: null,
    status: "loading",
    loadingMore: false,
    text: "",
    drawing: null,
    draft: null,
    padOpen: false,
    pickOpen: false,
    reactOpen: false,
    deleting: null,
    unseen: 0
  };

  scroller = React.createRef();
  unmounted = false;
  stick = true;
  prepended = false;
  readUpTo = 0;
  lastSend = 0;
  lastDraft = null;

  headers = () => ({ "x-macrobeat-user": this.context.userID });

  load = async () => {
    try {
      const response = await fetch(`/api/chat/room?limit=${PAGE}`, { headers: this.headers() });
      if (!response.ok) throw new Error(`Chat ${response.status}`);
      const page = await response.json();
      if (this.unmounted) return;
      this.context.rememberUsers(page.users);
      this.stick = true;
      this.setState(state => ({ items: mergeMessages(state.items, page.items), nextBefore: state.items.length ? state.nextBefore : page.nextBefore, status: "ready" }), this.markRead);
    } catch {
      if (!this.unmounted && !this.state.items.length) this.setState({ status: "error" });
    }
  };

  loadMore = async () => {
    const { nextBefore, loadingMore } = this.state;
    if (loadingMore || nextBefore === null) return;
    this.setState({ loadingMore: true });
    try {
      const response = await fetch(`/api/chat/room?limit=${PAGE}&before=${nextBefore}`, { headers: this.headers() });
      if (!response.ok) throw new Error(`Chat ${response.status}`);
      const page = await response.json();
      if (this.unmounted) return;
      this.context.rememberUsers(page.users);
      this.prepended = true;
      this.setState(state => ({ items: mergeMessages(state.items, page.items), nextBefore: page.nextBefore, loadingMore: false }));
    } catch {
      if (!this.unmounted) {
        this.setState({ loadingMore: false });
        this.context.notify("Couldn't load older messages");
      }
    }
  };

  markRead = () => {
    const { items } = this.state;
    const last = items[items.length - 1];
    this.context.setChatUnread(0);
    if (!last || document.hidden || last.createdAt <= this.readUpTo) return;
    this.readUpTo = last.createdAt;
    this.context.socket.emit("chat:read", { upTo: last.createdAt });
  };

  onMessage = message => {
    const mine = message.from === this.context.userID;
    if (mine) this.stick = true;
    const behind = !this.stick && !mine;
    this.setState(
      state => ({ items: mergeMessages(state.items, [message]), unseen: behind ? state.unseen + 1 : state.unseen }),
      this.markRead
    );
  };

  onDeleted = ({ id }) => this.setState(state => ({ items: removeMessage(state.items, id) }));

  // A rejected send puts the words back so they aren't lost
  onToast = ({ type }) => {
    if (type === "info" || Date.now() - this.lastSend > 1500 || !this.lastDraft) return;
    const { text, drawing } = this.lastDraft;
    this.lastDraft = null;
    this.setState(state => (state.text || state.drawing ? null : { text, drawing }));
  };

  onVisible = () => !document.hidden && this.markRead();

  componentDidMount() {
    const { socket } = this.context;
    this.load();
    socket.on("chat:message", this.onMessage);
    socket.on("chat:deleted", this.onDeleted);
    socket.on("toast", this.onToast);
    socket.on("connect", this.load);
    document.addEventListener("visibilitychange", this.onVisible);
  }

  componentWillUnmount() {
    this.unmounted = true;
    const { socket } = this.context;
    socket.off("chat:message", this.onMessage);
    socket.off("chat:deleted", this.onDeleted);
    socket.off("toast", this.onToast);
    socket.off("connect", this.load);
    document.removeEventListener("visibilitychange", this.onVisible);
  }

  getSnapshotBeforeUpdate() {
    const el = this.scroller.current;
    return el && this.prepended ? { height: el.scrollHeight, top: el.scrollTop } : null;
  }

  componentDidUpdate(prevProps, prevState, snapshot) {
    const el = this.scroller.current;
    if (!el) return;
    if (snapshot) {
      el.scrollTop = snapshot.top + (el.scrollHeight - snapshot.height);
      this.prepended = false;
    } else if (this.stick && prevState.items !== this.state.items) {
      el.scrollTop = el.scrollHeight;
    }
  }

  onScroll = () => {
    const el = this.scroller.current;
    this.stick = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
    if (this.stick && this.state.unseen) this.setState({ unseen: 0 });
    if (el.scrollTop < 120) this.loadMore();
  };

  jump = () => {
    const el = this.scroller.current;
    this.stick = true;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    this.setState({ unseen: 0 });
  };

  send = () => {
    const { text, drawing } = this.state;
    const { whisperTo, socket } = this.context;
    const body = text.trim();
    if (!body && !drawing) return;
    socket.emit("chat:send", { ...(whisperTo ? { to: whisperTo } : {}), ...(body ? { text: body } : {}), drawing });
    this.lastSend = Date.now();
    this.lastDraft = { text, drawing };
    this.stick = true;
    this.setState({ text: "", drawing: null });
  };

  confirmDelete = () => {
    this.context.socket.emit("chat:delete", { id: this.state.deleting.id });
    this.setState({ deleting: null });
  };

  renderTimeline(ctx) {
    const { items } = this.state;
    const groups = groupMessages(items);
    const me = { name: ctx.User.user, avatarVersion: ctx.User.avatarVersion };
    const nameOf = id => (ctx.userById(id) || {}).name || "Guest";
    let day = null;

    return groups.map(group => {
      const key = dayKeyOf(group.createdAt);
      const divider = key !== day && <div className="ch-day" key={`d${group.id}`}><span>{dayLabel(group.createdAt)}</span></div>;
      day = key;
      return (
        <React.Fragment key={group.id}>
          {divider}
          <MessageGroup
            group={group}
            user={ctx.userById(group.from) || {}}
            me={me}
            userID={ctx.userID}
            isHost={ctx.isHost}
            nameOf={nameOf}
            onDelete={message => this.setState({ deleting: message })}
          />
        </React.Fragment>
      );
    });
  }

  renderBody(ctx) {
    const { status, items, nextBefore, loadingMore } = this.state;
    if (status === "loading") return <Skeleton />;
    if (status === "error") {
      return (
        <Empty icon={IoChatbubbles} title="Couldn't load the chat" hint="Check your connection and try again">
          <button type="button" className="mb-button" onClick={this.load}>Retry</button>
        </Empty>
      );
    }
    if (items.length === 0) return <Empty icon={IoChatbubbles} title="No messages yet" hint="Say hi to everyone here, or draw something" />;
    return (
      <>
        <div className="ch-top">{loadingMore ? <span className="spinner" /> : nextBefore === null ? "Start of the last 30 days" : ""}</div>
        {this.renderTimeline(ctx)}
      </>
    );
  }

  renderPicker(ctx) {
    const { users = [], userID, whisperTo } = ctx;
    const present = new Set(users.map(u => u.id));
    const others = users.filter(u => u.id !== userID);
    const away = Object.values(ctx.known).filter(u => u.id !== userID && !present.has(u.id));
    const pick = id => {
      ctx.setWhisperTo(id);
      this.setState({ pickOpen: false });
    };
    const row = (u, here) => (
      <button type="button" key={u.id} className={`ch-pick ${whisperTo === u.id ? "ch-pick-on" : ""}`} onClick={() => pick(u.id)}>
        <UserAvatar id={u.id} name={u.name} version={u.avatarVersion} size={40} />
        <span className="ch-pick-name">{u.name || "Guest"}</span>
        <span className="ch-pick-state">{here ? "Here now" : "Away"}</span>
      </button>
    );
    return (
      <Sheet title="Whisper to…" onClose={() => this.setState({ pickOpen: false })}>
        {others.length + away.length === 0 && <Empty icon={IoLockClosed} title="Nobody else is here" hint="Whispers need someone to whisper to" />}
        {others.map(u => row(u, true))}
        {away.map(u => row(u, false))}
      </Sheet>
    );
  }

  render() {
    const ctx = this.context;
    const { text, drawing, draft, padOpen, pickOpen, reactOpen, deleting, unseen } = this.state;
    const whisper = ctx.whisperTo ? { id: ctx.whisperTo, ...(ctx.userById(ctx.whisperTo) || {}) } : null;
    const mini = ctx.Queue && ctx.Queue.CurrentSong;

    return (
      <div className={`ch ${mini ? "ch-mini" : ""}`}>
        <PageHead heading="Chat" />
        <div className="ch-scroll" ref={this.scroller} onScroll={this.onScroll}>{this.renderBody(ctx)}</div>
        {unseen > 0 && (
          <button type="button" className="ch-jump" onClick={this.jump}>
            <IoArrowDown /> {unseen} new
          </button>
        )}
        <Composer
          text={text}
          drawing={drawing}
          whisper={whisper}
          onText={text => this.setState({ text })}
          onDraw={() => this.setState({ padOpen: true, draft: drawing })}
          onClearDrawing={() => this.setState({ drawing: null })}
          onWhisper={() => this.setState({ pickOpen: true })}
          onClearWhisper={() => ctx.setWhisperTo(null)}
          onReact={() => this.setState({ reactOpen: true })}
          onSend={this.send}
        />

        <AnimatePresence>
          {padOpen && (
            <Sheet key="pad" title="Draw a message" onClose={() => this.setState({ padOpen: false })}>
              <DrawingPad value={drawing} onChange={draft => this.setState({ draft })} />
              <div className="ch-sheet-actions">
                <button type="button" className="mb-button mb-button-primary" disabled={!draft} onClick={() => this.setState({ drawing: draft, padOpen: false })}>Attach drawing</button>
              </div>
            </Sheet>
          )}
          {pickOpen && this.renderPicker(ctx)}
          {reactOpen && (
            <Sheet key="react" title="React" onClose={() => this.setState({ reactOpen: false })}>
              <ReactionGrid socket={ctx.socket} />
            </Sheet>
          )}
          {deleting && (
            <Sheet key="delete" title="Delete this message?" onClose={() => this.setState({ deleting: null })}>
              <div className="ch-delete">
                {deleting.text && <div className="ch-delete-text">{deleting.text}</div>}
                {deleting.drawing && <DrawingView className="ch-delete-draw" drawing={deleting.drawing} />}
                <p>{deleting.to ? "It disappears for both of you." : "It disappears for everyone."}</p>
                <div className="ch-sheet-actions">
                  <button type="button" className="mb-button" onClick={() => this.setState({ deleting: null })}>Cancel</button>
                  <button type="button" className="mb-button ch-danger" onClick={this.confirmDelete}>Delete</button>
                </div>
              </div>
            </Sheet>
          )}
        </AnimatePresence>
      </div>
    );
  }
}

export default Chat;
