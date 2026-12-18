import { IoAddCircleOutline, IoClose, IoDisc, IoListCircle, IoList, IoMic, IoMusicalNote, IoPlay, IoRemoveCircleOutline, IoShareSocial, IoSparkles } from "react-icons/io5";
import React, { Component } from "react";
import { createRoot } from "react-dom/client";
import Speaker from "./Speaker/Speaker";
import { SpeakerClient } from "./Speaker/SpeakerClient";
import "./theme.css";
import "./Components/ui.css";
import { AppContext } from "./AppContext";
import Dexie from 'dexie';
import { shareLink, shareTrack } from "./Components/shareLink";
import TabBar from "./Components/TabBar";
import MiniPlayer from "./Components/MiniPlayer";
import Sidebar from "./Desktop/Sidebar";
import SidePanel from "./Desktop/SidePanel";
import { WIDE_QUERY, chatVisible, readWide, widen } from "./Desktop/layout";
import SelectionBar from "./Components/SelectionBar";
import { BackClose, closeTopOverlay } from "./Components/backStack";
import { NONE as NO_SELECTION, rangeEntries, selectAllEntries, songKey, toggleEntry } from "./Components/selection";
import { applyAccent, getAccent } from "./Components/accent";
import io from "socket.io-client";
import { installOutbox, verifySocket, LONG_HIDDEN_MS, GIVE_UP_MESSAGE } from "./outbox";

import Home from "./Home/Home";
import NowPlaying from "./NowPlaying/NowPlaying";

import Library from "./View Models/Library";
import { applyLibraryDelta } from "./libraryCache";
import Queue from "./View Models/Queue";
import LibraryScreen from "./Library/Library";
import History from "./History/History";
import Search from "./Search/Search";
import NewUser from "./NewUser/NewUser";

import { AnimatePresence, motion } from "motion/react";
import ContextMenu from "./Components/ContextMenu";
import CollectionView from "./Components/CollectionView";
import People from "./People/People";
import PartySettings from "./Settings/PartySettings";
import Removed from "./People/Removed";
import { canEditSong, isHostRole } from "./Components/permissions";
import PlayingQueue from "./NowPlaying/PlayingQueueDragnDrop";
import ScrollToTop from "./Components/ScrollToTop";
import Settings from "./Settings/Settings";
import JoinQr from "./Party/JoinQr";
import { linkCodeFromPath, cleanCode } from "./Link/linkTools";
import HostClaim from "./Party/HostClaim";
import Chat from "./Chat/Chat";
import ProfileSheet from "./Status/ProfileSheet";
import PokeToast from "./Status/PokeToast";
import AddToPlaylist from "./Playlists/AddToPlaylist";
import keepFocusVisible from "./Components/keepFocusVisible";
import { byUser, withoutExpired } from "./Status/statusTools";
import { DEFAULT_SETTINGS } from "./Party/partyTools";
import "./Install/install";
import { loadMediaControls, mediaControlsSupported, saveMediaControls } from "./mediaControls";
import { MediaSession } from "./mediaSession";
import { canPause, playPauseEvent } from "./playControl";
import { carriesLink, droppedUrl, shortcutFor } from "./shortcuts";
import { setTabIcon, tabTitle } from "./tabTitle";
import { desktopNotifySupported, loadDesktopNotify, mentionNotice, saveDesktopNotify, shouldNotify, songNotice } from "./desktopNotify";

const CHAT_TAB = 3;
const SEARCH_TAB = 1;

//"./View Models/YouTubeSearch.json"

//const Results = require("./View Models/YouTubeSearch.json");

const uuidv4 = () => {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    var r = (Math.random() * 16) | 0,
      v = c == "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const variants = {
  hidden: {
    opacity: 0
  },
  visible: {
    opacity: 1
  },
  exit: {
    opacity: 0
  }
};

const AnimateTabChange = props => (
  <motion.div
    onAnimationStart={props.animating}
    variants={variants}
    initial="hidden"
    animate="visible"
    exit="exit"
    transition={{
      duration: 0.2
    }}
  >
    {props.children}
  </motion.div>
);

class App extends Component {
  constructor(props) {
    super(props);

    window.db = new Dexie("macrobeat");
    window.db.version(1).stores({
      user: "ID"
    });
    // The library is kept on the device so reconnects don't download it again
    window.db.version(2).stores({
      user: "ID",
      library: "key"
    });

    this.state = {
      tab: 0,
      User: {
        user: undefined,
        avatarVersion: undefined
      },
      Queue: null,
      Library: null,
      loading: false,
      animating: false,
      nowPlayingOpen: false,
      contextOpen: false,
      contextItems: [],
      selection: NO_SELECTION,
      collectionOpen: false,
      collectionItem: null,
      collectionType: "",
      queueOpen: false,
      showScrollToTop: false,
      playing: false,
      socket: io({ autoConnect: false }),
      firstLoginOpen: false,
      mediaControls: loadMediaControls(),
      desktopNotify: loadDesktopNotify(),
      settingsOpen: false,
      users: [],
      speakers: [],
      peopleOpen: false,
      partyOpen: false,
      joinQrOpen: false,
      userID: null,
      kicked: false,
      status: "idle",
      positionMs: 0,
      positionReceivedAt: performance.now(),
      currentDuration: 0,
      repeatState: false,
      volume: 100,
      statuses: {},
      known: {},
      chatUnread: 0,
      wide: readWide(),
      panelTab: "queue",
      whisperTo: null,
      profileId: null,
      pickerTracks: null,
      pickerTitle: undefined,
      poke: null,
      wiggleId: null,
      claim: null,
      settings: DEFAULT_SETTINGS,
      capabilities: { loudness: false },
      skipVotes: null,
      similarRequest: null
    };
  }

  getData = async () => {
    this.setState({ loading: true });

    //Replace with actual fetch
    // setTimeout(() => {
    //   const library = new Library([], []);
    //   this.setState({
    //     Library: library,
    //     User: {
    //       user: "Burgy",
    //       img: "https://i.imgur.com/nKuE1ep.jpg"
    //     },
    //     Queue: new Queue(library.Songs, 0, this.state.socket)
    //   });

    //   this.setState({ loading: false });
    // }, 2000);
  };

  accentImage = null;

  // Every screen follows the artwork of whatever is playing
  syncAccent = () => {
    const song = this.state.Queue && this.state.Queue.CurrentSong;
    const image = song ? song.Image : "";
    if (image === this.accentImage) return;
    this.accentImage = image;
    getAccent(image).then(accent => this.accentImage === image && applyAccent(accent));
  };

  componentDidUpdate(prevProps, prevState) {
    this.syncAccent();
    this.syncTab();
    this.dropStaleSelection(prevState);

    if (prevState.contextOpen !== this.state.contextOpen || prevState.nowPlayingOpen !== this.state.nowPlayingOpen) {
      if (this.state.contextOpen || this.state.nowPlayingOpen) {
        document.body.style.overflow = "hidden";
      } else {
        document.body.style.overflow = "unset";
      }
    }
  }

  htmlNode = null;

  componentDidMount = async () => {
    this.getData();
    this.htmlNode = document.querySelectorAll("html")[0];
    this.htmlNode.addEventListener("wheel", this.scrollEvent, {
      capture: false,
      passive: true
    });
    window.addEventListener("scroll", this.scrollEvent, { passive: true });
    window.addEventListener("keydown", this.escapeSelection);
    window.addEventListener("keydown", this.shortcut);
    window.addEventListener("dragstart", this.markInnerDrag);
    window.addEventListener("dragend", this.markInnerDrag);
    window.addEventListener("dragover", this.allowLinkDrop);
    window.addEventListener("drop", this.dropLink);
    // Media controls need a real gesture to start the silent audio
    ["pointerdown", "keydown"].forEach(type => window.addEventListener(type, this.firstGesture, { capture: true }));

    let userID = await window.db.user.toArray();

    if (!userID || userID.length < 1) {
      userID = uuidv4();
      window.db.user.put({ ID: userID });
    } else {
      userID = userID.reduce((acc, row) => row).ID;
    }

    const saved = await window.db.library.get("library").catch(() => null);
    if (saved && Array.isArray(saved.songs)) this.useLibrary(saved.songs, saved.version, false);

    //Attempt login; the id also rides on every connect so the server knows who this is before any other event
    this.setState({ userID });
    this.state.socket.auth = { id: userID };
    // Actions wait for a live, identified socket and are retried, so none vanish on a flaky reconnect
    this.outbox = installOutbox({
      socket: this.state.socket,
      makeId: uuidv4,
      isIdentified: () => this.identified,
      onGiveUp: () => this.showToast({ message: GIVE_UP_MESSAGE })
    });

    this.wideQuery = window.matchMedia(WIDE_QUERY);
    this.wideQuery.addEventListener("change", this.wideChanged);
    if (this.state.wide) this.wideChanged(this.wideQuery);

    //Set up event listeners
    this.state.socket.on("queue:state", this.queueState);
    this.state.socket.on("presence", this.presence);
    this.state.socket.on("playback", this.playback);
    this.state.socket.on("init", this.handleLogIn);
    this.state.socket.on("library:delta", this.libraryDelta);
    this.state.socket.on("library:full", ({ songs, version }) => this.useLibrary(songs, version));
    this.state.socket.on("kicked", this.attemptKick);
    // Removed by a host: start over at the welcome screen as someone new
    this.state.socket.on("user:removed", () => window.location.reload());
    this.state.socket.on("toast", this.showToast);
    this.state.socket.on("status:changed", this.statusChanged);
    this.state.socket.on("chat:message", this.chatMessage);
    this.state.socket.on("poked", this.poked);
    this.state.socket.on("host:claimed", this.hostClaimed);
    this.state.socket.on("host:claimFailed", this.hostClaimFailed);
    this.state.socket.on("link:done", this.linkDone);
    this.state.socket.on("link:failed", this.linkFailed);
    this.state.socket.on("settings:changed", this.settingsChanged);
    this.state.socket.on("skip:votes", this.skipVotesChanged);
    this.pruneTimer = setInterval(() => this.setState(({ statuses }) => { const live = withoutExpired(statuses); return live === statuses ? null : { statuses: live }; }), 30000);
    // The reply to init logs in, on the first connect and after every reconnect
    this.state.socket.on("connect", () => this.state.socket.emit("init", { id: userID, libraryVersion: this.libraryVersion }));
    this.state.socket.on("disconnect", () => (this.identified = false));
    this.state.socket.connect();
    // Coming back to the page shouldn't wait out socket.io's reconnect backoff
    window.addEventListener("online", this.reconnectNow);
    window.addEventListener("pageshow", this.reconnectNow);
    document.addEventListener("visibilitychange", this.reconnectIfVisible);
  };

  componentWillUnmount() {
    this.wideQuery && this.wideQuery.removeEventListener("change", this.wideChanged);
    window.removeEventListener("keydown", this.escapeSelection);
    window.removeEventListener("keydown", this.shortcut);
    window.removeEventListener("dragstart", this.markInnerDrag);
    window.removeEventListener("dragend", this.markInnerDrag);
    window.removeEventListener("dragover", this.allowLinkDrop);
    window.removeEventListener("drop", this.dropLink);
    ["pointerdown", "keydown"].forEach(type => window.removeEventListener(type, this.firstGesture, { capture: true }));
    window.removeEventListener("online", this.reconnectNow);
    window.removeEventListener("pageshow", this.reconnectNow);
    document.removeEventListener("visibilitychange", this.reconnectIfVisible);
  }

  reconnectNow = () => {
    if (!this.state.socket.connected) this.state.socket.connect();
  };

  identified = false;
  hiddenAt = 0;

  reconnectIfVisible = () => {
    if (document.visibilityState === "hidden") return (this.hiddenAt = Date.now());
    this.reconnectNow();
    // The socket can claim to be connected after a long sleep; make it prove it
    if (this.hiddenAt && Date.now() - this.hiddenAt > LONG_HIDDEN_MS) verifySocket({ socket: this.state.socket });
    this.hiddenAt = 0;
  };

  attemptKick = ({ userKicked }) => {
    if (userKicked === this.state.userID) this.setState({ kicked: true });
  };

  useLibrary = (songs, version, save = true) => {
    this.librarySongs = songs;
    this.libraryVersion = version;
    this.setState({ Library: new Library(songs, []) });
    if (save) window.db.library.put({ key: "library", version, songs }).catch(() => {});
  };

  // A change built on a copy this phone doesn't have means it missed one, so it fetches the whole thing
  libraryDelta = delta => {
    if (!this.librarySongs || delta.from !== this.libraryVersion) return this.state.socket.emit("library:get");
    this.useLibrary(applyLibraryDelta(this.librarySongs, delta), delta.version);
  };

  // Opening /link/<code> redeems it once the server knows this device; a fresh one skips making a profile
  redeemLink = () => {
    const { linkCode } = this.props;
    if (!linkCode || this.linkSent) return false;
    this.linkSent = true;
    this.state.socket.emit("link:redeem", { code: linkCode });
    return true;
  };

  // This device now is the other profile: swap the stored id and start over as them
  linkDone = async ({ id }) => {
    await window.db.user.clear();
    await window.db.user.put({ ID: id });
    window.location.replace("/");
  };

  linkFailed = () => {
    if (!this.props.linkCode) return;
    window.history.replaceState(null, "", "/");
    if (!this.identified) this.setState({ firstLoginOpen: true });
  };

  handleLogIn = data => {
    this.identified = !!data.loggedIn;
    if (!data.loggedIn) {
      if (!this.redeemLink()) this.setState({ firstLoginOpen: true });
    } else {
      this.redeemLink();
      this.outbox.flush();
      if (data.hasOwnProperty("library")) this.useLibrary(data.library, data.libraryVersion);
      else if (data.libraryVersion !== this.libraryVersion) this.state.socket.emit("library:get");
      this.setState({
        User: data.User,
        firstLoginOpen: false,
        loading: false,
        ...(data.settings ? { settings: { ...DEFAULT_SETTINGS, ...data.settings } } : {}),
        ...(data.capabilities ? { capabilities: data.capabilities } : {})
      });
      this.loadSocial();
      this.claimHost();
    }
  };

  loadSocial = async () => {
    try {
      const [statuses, unread] = await Promise.all([
        fetch("/api/statuses").then(r => (r.ok ? r.json() : [])),
        fetch("/api/chat/unread", { headers: { "x-macrobeat-user": this.state.userID } }).then(r => (r.ok ? r.json() : { unread: 0 }))
      ]);
      this.setState({ statuses: byUser(statuses), chatUnread: this.chatOpen() ? 0 : unread.unread });
    } catch {
      // Statuses and the badge are nice to have; the next event fills them in
    }
  };

  statusChanged = ({ userId, status }) =>
    this.setState(({ statuses }) => {
      const next = { ...statuses };
      if (status) next[userId] = status;
      else delete next[userId];
      return { statuses: next };
    });

  chatMessage = message => {
    const me = this.state.User && { id: this.state.userID, name: this.state.User.user };
    const from = this.userById(message.from);
    const notice = mentionNotice(message, me, from && from.name);
    if (notice) this.desktopNotice(notice.title, notice.body, "chat");
    if (message.from === this.state.userID || (this.chatOpen() && !document.hidden)) return;
    this.setState(({ chatUnread }) => ({ chatUnread: chatUnread + 1 }));
  };

  poked = ({ from }) => {
    clearTimeout(this.wiggleTimer);
    this.setState({ poke: { from, key: Date.now() }, wiggleId: from });
    this.wiggleTimer = setTimeout(() => this.setState({ wiggleId: null }), 1800);
  };

  pokeBack = () => {
    const { poke } = this.state;
    if (poke) this.state.socket.emit("poke", { userId: poke.from });
    this.setState({ poke: null });
  };

  // Opening /host/<secret> claims host once this person is signed in
  claimHost = () => {
    const { hostSecret } = this.props;
    if (!hostSecret || this.claimSent) return;
    this.claimSent = true;
    this.state.socket.emit("host:claim", { secret: hostSecret });
  };

  lastError = { message: "", at: 0 };

  settingsChanged = ({ settings }) => {
    this.pendingSettings = {};
    this.setState({ settings: { ...DEFAULT_SETTINGS, ...settings } });
  };

  skipVotesChanged = skipVotes => this.setState({ skipVotes });

  pendingSettings = {};

  // Applies at once; an error toast right after puts the old value back
  setSetting = (key, value) => {
    const prev = this.pendingSettings[key] ? this.pendingSettings[key].prev : this.state.settings[key];
    this.pendingSettings[key] = { prev, at: Date.now() };
    this.setState(({ settings }) => ({ settings: { ...settings, [key]: value } }));
    this.state.socket.emit("settings:update", { key, value });
  };

  rollBackSettings = () => {
    const stale = Object.entries(this.pendingSettings).filter(([, { at }]) => Date.now() - at < 2500);
    if (stale.length === 0) return;
    stale.forEach(([key]) => delete this.pendingSettings[key]);
    this.setState(({ settings }) => ({ settings: { ...settings, ...Object.fromEntries(stale.map(([key, { prev }]) => [key, prev])) } }));
  };

  finishClaim = result => {
    window.history.replaceState(null, "", "/");
    this.setState({ claim: result });
  };

  hostClaimed = () => this.finishClaim({ ok: true });

  hostClaimFailed = payload => {
    const toast = Date.now() - this.lastError.at < 1500 ? this.lastError.message : "";
    const message = (payload && payload.message) || toast;
    this.finishClaim({ ok: false, message: /too|fast|moment|limit|again|wait/i.test(message) ? message : "That host link isn't valid" });
  };

  dismissClaim = () => {
    window.history.replaceState(null, "", "/");
    this.setState({ claim: null });
  };

  rememberUsers = users =>
    this.setState(({ known }) => ({ known: { ...known, ...Object.fromEntries((users || []).map(u => [u.id, u])) } }));

  userById = id => {
    const { users, known, userID, User } = this.state;
    if (id === userID && User) return { id, name: User.user, avatarVersion: User.avatarVersion, role: User.role };
    return users.find(u => u.id === id) || known[id] || null;
  };

  openProfile = profileId => this.setState({ profileId });

  chatOpen = () => chatVisible({ wide: this.state.wide, tab: this.state.tab, panelTab: this.state.panelTab, chatTab: CHAT_TAB });

  openWhisper = id => this.setState({ whisperTo: id, profileId: null, ...(this.state.wide ? { panelTab: "chat", chatUnread: 0 } : { tab: CHAT_TAB }) });

  setPanelTab = panelTab => this.setState({ panelTab, ...(panelTab === "chat" ? { chatUnread: 0 } : {}) });

  // The sidebar's Chat opens the side panel's chat instead of a page
  setSidebarTab = tab => (tab === CHAT_TAB ? this.setPanelTab("chat") : this.setTab(tab));

  wideChanged = e => this.setState(({ tab }) => ({ wide: e.matches, ...(e.matches ? widen({ tab, chatTab: CHAT_TAB }) : {}) }));

  openAddToPlaylist = (tracks, title) => this.setState({ pickerTracks: tracks, pickerTitle: title, contextOpen: false });

  scrollEvent = e => {
    const show = this.htmlNode.scrollTop > 50;
    if (show !== this.state.showScrollToTop) this.setState({ showScrollToTop: show });
  };

  scrollToTop = () => {
    this.setState({ showScrollToTop: false });
    this.htmlNode.scrollTo(0, 0);
  };

  toggleSelected = (song, scope) => this.setState(({ selection }) => ({ selection: toggleEntry(selection, song, scope) }));

  rangeSelected = (song, scope) => this.setState(({ selection }) => ({ selection: rangeEntries(selection, song, scope) }));

  startSelection = scope => {
    const entries = new Map(scope.songs.map(song => [songKey(song), { key: songKey(song), song }]));
    this.setState({ selection: { entries: [...entries.values()], scope } });
  };

  selectAllSelected = () => this.setState(({ selection }) => ({ selection: selectAllEntries(selection) }));

  clearSelection = () => this.state.selection.entries.length > 0 && this.setState({ selection: NO_SELECTION });

  // Esc closes the newest popup, sheet or drawer first, then drops a selection
  escapeSelection = e => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    if (closeTopOverlay()) return e.preventDefault();
    this.clearSelection();
  };

  // Picking belongs to one tab and one overlay, so changing either ends it
  dropStaleSelection = prev => {
    const s = this.state;
    const moved = prev.tab !== s.tab || ["nowPlayingOpen", "contextOpen", "collectionOpen", "queueOpen", "peopleOpen", "partyOpen", "settingsOpen", "joinQrOpen", "firstLoginOpen", "profileId", "pickerTracks"].some(key => !prev[key] !== !s[key]);
    if (moved) this.clearSelection();
  };

  setTab = tab => this.setState({ tab, ...(tab === CHAT_TAB ? { chatUnread: 0 } : {}) });

  setAnimating = () => {
    document.body.style.overflow = "hidden";

    setTimeout(() => (document.body.style.overflow = "unset"), 500);
  };

  showToast = ({ message, type }) => {
    // Info toasts announce role changes; ask for fresh state in case presence was missed
    if (type === "info") this.state.socket.emit("getupdate");
    clearTimeout(this.toastTimer);
    if (type === "error") {
      this.lastError = { message, at: Date.now() };
      this.rollBackSettings();
    }
    this.toastId = (this.toastId || 0) + 1;
    this.setState({ toast: message, toastKey: this.toastId });
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 5000);
  };

  queueState = ({ queue, currentSong, repeat, people }) => {
    // People who added songs and have since left still need a name and avatar
    if (people && people.length) this.rememberUsers(people);
    const prev = this.state.Queue && this.state.Queue.CurrentSong;
    const text = this.state.Queue && songNotice(prev && prev.queueId, queue[currentSong], this.state.userID);
    if (text) this.desktopNotice("Macrobeat", text, "song");
    this.setState({
      Queue: new Queue(queue, currentSong, this.state.socket),
      repeatState: repeat
    }, this.richMediaNotification);
  };

  // Roles change live: presence carries everyone's current role, including this user's
  presence = ({ users }) =>
    this.setState(state => {
      const me = users.find(u => u.id === state.userID);
      const User = me && state.User && me.role !== state.User.role ? { ...state.User, role: me.role } : state.User;
      return { users, User, peopleOpen: state.peopleOpen && isHostRole(User && User.role), partyOpen: state.partyOpen && isHostRole(User && User.role) };
    });

  // The position is only a snapshot: NowPlaying adds the time since positionReceivedAt while playing
  playback = ({ status, playing, positionMs, durationMs, volume, speakers }) => {
    this.setState({
      status,
      playing,
      positionMs,
      positionReceivedAt: performance.now(),
      currentDuration: durationMs / 1000,
      volume,
      speakers: speakers || []
    }, this.richMediaNotification);
  };

  mediaSession = new MediaSession({
    read: () => {
      const { User, settings, Queue, playing, status, positionMs, positionReceivedAt, currentDuration } = this.state;
      const isHost = isHostRole(User && User.role);
      return {
        song: Queue && Queue.CurrentSong,
        playing,
        ticking: status === "playing",
        positionMs,
        receivedAt: positionReceivedAt,
        duration: currentDuration,
        isHost,
        canPause: canPause(isHost, settings)
      };
    },
    act: (action, value) => {
      const { socket, Queue } = this.state;
      if (action === "play" || action === "pause") socket.emit(action);
      if (action === "next") socket.emit("nextTrack");
      if (action === "prev") socket.emit("prevTrack");
      if (action === "seek" && Queue) Queue.Seek(value);
    }
  });

  setUpNotification = () => {
    if (this.state.mediaControls && mediaControlsSupported()) this.mediaSession.setUp();
  };

  tearDownNotification = () => this.mediaSession.tearDown();

  richMediaNotification = () => this.mediaSession.sync();

  firstGesture = () => {
    ["pointerdown", "keydown"].forEach(type => window.removeEventListener(type, this.firstGesture, { capture: true }));
    this.setUpNotification();
  };

  setMediaControls = on => {
    saveMediaControls(on);
    this.setState({ mediaControls: on }, on ? this.setUpNotification : this.tearDownNotification);
  };

  canPause = () => canPause(isHostRole(this.state.User && this.state.User.role), this.state.settings);

  playPause = () => {
    if (this.canPause()) this.state.socket.emit(playPauseEvent(this.state.playing));
  };

  shortcut = e => {
    if (!this.identified || this.state.firstLoginOpen) return;
    const action = shortcutFor(e, { isHost: isHostRole(this.state.User && this.state.User.role), canPause: this.canPause() });
    if (!action) return;
    e.preventDefault();
    if (action === "playPause") this.playPause();
    if (action === "next") this.state.socket.emit("nextTrack");
    if (action === "prev") this.state.socket.emit("prevTrack");
    if (action === "search") this.goToSearch();
  };

  // Overlays cover the Search tab, so they step aside before the field takes focus
  goToSearch = () => {
    this.setState({ tab: SEARCH_TAB, nowPlayingOpen: false, queueOpen: false, collectionOpen: false, collectionItem: null, contextOpen: false, contextItems: [], settingsOpen: false });
    const started = Date.now();
    const focus = () => {
      const field = document.getElementById("searchField");
      if (field) return field.focus();
      if (Date.now() - started < 1000) requestAnimationFrame(focus);
    };
    requestAnimationFrame(focus);
  };

  // Links dragged from inside the page (art, chips) shouldn't queue themselves
  innerDrag = false;

  markInnerDrag = e => (this.innerDrag = e.type === "dragstart");

  allowLinkDrop = e => {
    if (this.innerDrag || !this.identified || !e.dataTransfer || !carriesLink(e.dataTransfer.types)) return;
    if (e.target && e.target.closest && e.target.closest("input, textarea, [contenteditable='true']")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  dropLink = e => {
    if (this.innerDrag || !this.identified || !e.dataTransfer || !carriesLink(e.dataTransfer.types)) return;
    if (e.target && e.target.closest && e.target.closest("input, textarea, [contenteditable='true']")) return;
    e.preventDefault();
    const url = droppedUrl(type => e.dataTransfer.getData(type));
    if (url) this.state.socket.emit("queueUrl", { url });
    else this.showToast({ message: "That doesn't look like a link" });
  };

  shownTitle = null;
  shownIcon = null;

  syncTab = () => {
    const { Queue, playing } = this.state;
    const song = Queue && Queue.CurrentSong;
    const title = tabTitle(song, playing);
    if (title !== this.shownTitle) document.title = this.shownTitle = title;
    const icon = (song && song.Image) || "";
    if (icon !== this.shownIcon) setTabIcon((this.shownIcon = icon));
  };

  setDesktopNotify = async on => {
    if (on && desktopNotifySupported() && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Old Safari only takes a callback; the toggle then waits for the next try
      }
    }
    const allowed = on && desktopNotifySupported() && Notification.permission === "granted";
    if (on && !allowed) this.showToast({ message: "Notifications are blocked in your browser settings" });
    saveDesktopNotify(allowed);
    this.setState({ desktopNotify: allowed });
  };

  desktopNotice = (title, body, tag) => {
    const permission = desktopNotifySupported() ? Notification.permission : "denied";
    if (!shouldNotify({ enabled: this.state.desktopNotify, hidden: document.hidden, permission })) return;
    try {
      const note = new Notification(title, { body, tag, icon: "/img/logo/icon-192.png" });
      note.onclick = () => {
        window.focus();
        note.close();
      };
    } catch {
      // Android Chrome only notifies through a service worker
    }
  };

  reorderQueue = queue => {
    this.setState(
      {
        Queue: new Queue(
          queue,
          this.state.Queue.CurrentSongIndex,
          this.state.socket
        )
      },
      () => this.state.socket.emit("reorder", queue)
    );
  };

  openNowPlaying = () => {
    this.setState({ nowPlayingOpen: true });
    this.state.socket.emit("getupdate");
  };

  toggleNowPlaying = () => {
    this.setState(s => ({ nowPlayingOpen: !s.nowPlayingOpen }));
    this.state.socket.emit("getupdate");
  };

  getTab = () => {
    switch (this.state.tab) {
      case 0:
        return (
          <AnimateTabChange animating={this.setAnimating} key="home">
            <Home toggleNowPlaying={this.openNowPlaying} goToSearch={() => this.setTab(1)} />
          </AnimateTabChange>
        );
      case 1:
        return (
          <AnimateTabChange animating={this.setAnimating} key="search">
            <Search />
          </AnimateTabChange>
        );
      case 2:
        return (
          <AnimateTabChange animating={this.setAnimating} key="library">
            <LibraryScreen />
          </AnimateTabChange>
        );
      case 3:
        return (
          <AnimateTabChange animating={this.setAnimating} key="chat">
            <Chat />
          </AnimateTabChange>
        );
      case 4:
        return (
          <AnimateTabChange animating={this.setAnimating} key="history">
            <History />
          </AnimateTabChange>
        );
    }
  };

  shareItem = () => ({
    key: "share",
    title: "Share",
    onClick: async () => {
      const result = await shareTrack(this.state.contextSelection);
      if (result === "copied") this.showToast({ message: "Link copied" });
      if (result === "failed") this.showToast({ message: "Could not share that link", type: "error" });
      this.closeContextMenu();
    },
    icon: IoShareSocial
  });

  similarItem = () => ({
    key: "similar",
    title: "Find similar",
    // Similar songs show as a search, so every overlay steps aside for the Search tab
    onClick: () => this.setState({
      similarRequest: { track: this.state.contextSelection, at: Date.now() },
      tab: 1,
      contextOpen: false,
      contextItems: [],
      nowPlayingOpen: false,
      queueOpen: false,
      collectionOpen: false,
      collectionItem: null
    }),
    icon: IoSparkles
  });

  contextItems = type => {
    type = type.toLowerCase();
    switch (type) {
      case "song":
        return [
          {
            key: "next",
            title: "Play next",
            onClick: () => {
              this.state.Queue.PlayNext(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoMusicalNote
          },
          {
            key: "queue",
            title: "Add to queue",
            onClick: () => {
              this.state.Queue.AddToQueue(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoList
          },
          {
            key: "library",
            title: "Remove song library",
            onClick: () => {
              this.state.Queue.RemoveFromLibrary(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoRemoveCircleOutline
          },
          {
            key: "artist",
            title: "Go to artist",
            onClick: item => {
              this.openCollection(
                this.state.Library.getArtist(item.Artist),
                "artist"
              );
              this.closeContextMenu();
            },
            icon: IoMic
          },
          {
            key: "album",
            title: "Go to album",
            onClick: item => {
              this.openCollection(
                this.state.Library.getAlbum(item.Album),
                "album"
              );
              this.closeContextMenu();
            },
            icon: IoDisc
          },
          {
            key: "playlist",
            title: "Add to playlist…",
            onClick: () => this.openAddToPlaylist([this.state.contextSelection]),
            icon: IoListCircle
          },
          this.similarItem(),
          this.shareItem()
        ];
      case "queue":
        return [
          {
            key: "playNow",
            title: "Play now",
            onClick: () => {
              this.state.socket.emit("jumpTo", { queueId: this.state.contextSelection.queueId });
              this.closeContextMenu();
            },
            icon: IoPlay
          },
          {
            key: "next",
            title: "Play next",
            onClick: () => {
              this.state.Queue.PlayNext(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoMusicalNote
          },
          {
            key: "queue",
            title: "Remove from queue",
            onClick: () => {
              this.state.Queue.RemoveFromQueue(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoRemoveCircleOutline
          },
          {
            key: "artist",
            title: "Go to artist",
            onClick: item => {
              this.openCollection(
                this.state.Library.getArtist(item.Artist),
                "artist"
              );
              this.closeContextMenu();
            },
            icon: IoMic
          },
          {
            key: "album",
            title: "Go to album",
            onClick: item => {
              this.openCollection(
                this.state.Library.getAlbum(item.Album),
                "album"
              );
              this.closeContextMenu();
            },
            icon: IoDisc
          },
          {
            key: "playlist",
            title: "Add to playlist…",
            onClick: () => this.openAddToPlaylist([this.state.contextSelection]),
            icon: IoListCircle
          },
          this.similarItem(),
          this.shareItem()
        ];
      case "searchsong":
        return [
          {
            key: "next",
            title: "Play next",
            onClick: () => {
              this.state.Queue.PlayNext(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoMusicalNote
          },
          {
            key: "queue",
            title: "Add to queue",
            onClick: () => {
              this.state.Queue.AddToQueue(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoList
          },
          {
            key: "library",
            title: "Add song to library",
            onClick: () => {
              this.state.Queue.AddToLibrary(this.state.contextSelection);
              this.closeContextMenu();
            },
            icon: IoAddCircleOutline
          },
          {
            key: "playlist",
            title: "Add to playlist…",
            onClick: () => this.openAddToPlaylist([this.state.contextSelection]),
            icon: IoListCircle
          },
          this.similarItem(),
          this.shareItem()
        ];
      case "album":
        return [
          {
            key: "next",
            title: "Play album next",
            onClick: () => {
              this.state.Queue.PlaySongsNext(this.state.contextSelection.Songs);
              this.closeContextMenu();
            },
            icon: IoMusicalNote
          },
          {
            key: "queue",
            title: "Add all songs to queue",
            onClick: () => {
              this.state.Queue.AddSongsToQueue(
                this.state.contextSelection.Songs
              );
              this.closeContextMenu();
            },
            icon: IoList
          },
          {
            key: "artist",
            title: "Go to artist",
            onClick: item => {
              this.openCollection(
                this.state.Library.getArtist(item.Artist),
                "artist"
              );
              this.closeContextMenu();
            },
            icon: IoMic
          },
          {
            key: "playlist",
            title: "Add all to playlist",
            onClick: () => this.openAddToPlaylist(this.state.contextSelection.Songs),
            icon: IoListCircle
          },
          {
            key: "library",
            title: "Remove album from library",
            onClick: () => {
              this.state.Queue.RemoveFromAlbumLibrary(
                this.state.contextSelection
              );
              this.closeContextMenu();
            },
            icon: IoRemoveCircleOutline
          }
          // {
          //   key: "share",
          //   title: "Share",
          //   onClick: () => { console.log("Share"); this.closeContextMenu(); },
          //   icon: IoShareSocial
          // }
        ];
      case "artist":
        return [
          {
            key: "next",
            title: "Play all artist's songs next",
            onClick: () => {
              this.state.Queue.PlaySongsNext(this.state.contextSelection.Songs);
              this.closeContextMenu();
            },
            icon: IoMusicalNote
          },
          {
            key: "queue",
            title: "Add all artist's songs to queue",
            onClick: () => {
              this.state.Queue.AddSongsToQueue(
                this.state.contextSelection.Songs
              );
              this.closeContextMenu();
            },
            icon: IoList
          },
          {
            key: "playlist",
            title: "Add all to playlist",
            onClick: () => this.openAddToPlaylist(this.state.contextSelection.Songs),
            icon: IoListCircle
          },
          {
            key: "library",
            title: "Remove artist from library",
            onClick: () => {
              this.state.Queue.RemoveFromArtistLibrary(
                this.state.contextSelection
              );
              this.closeContextMenu();
            },
            icon: IoRemoveCircleOutline
          }
          // {
          //   key: "share",
          //   title: "Share",
          //   onClick: () => { console.log("Share"); this.closeContextMenu(); },
          //   icon: IoShareSocial
          // }
        ];
      default:
        return [];
    }
  };

  openContextMenu = (item, type) => {
    //attach item to command

    let items = [];

    items = this.contextItems(type);

    if (!shareLink(item)) {
      items = items.filter(entry => entry.key !== "share");
    }

    if (type === "queue") {
      const current = this.state.Queue && this.state.Queue.CurrentSong;
      const isHost = isHostRole(this.state.User && this.state.User.role);
      if (!isHost || (current && current.queueId === item.queueId)) {
        items = items.filter(entry => entry.key !== "playNow");
      }
    }

    // Guests can only take their own songs out of the queue
    if (type === "queue" && !canEditSong(isHostRole(this.state.User && this.state.User.role), this.state.userID, item)) {
      items = items.filter(entry => entry.key !== "queue");
    }

    this.setState({
      contextOpen: true,
      contextItems: items,
      contextSelection: item,
      contextType: type
    });
  };

  closeContextMenu = () =>
    this.setState({ contextOpen: false, contextItems: [] });

  openCollection = (item, type) => {
    this.setState({
      contextOpen: false,
      collectionOpen: true,
      collectionItem: item,
      collectionType: type
    });
  };

  // The open album or artist follows library changes, so songs added or removed show up right away
  liveCollection = (item, type, library) => {
    if (!item || !library || item.remote) return item;
    const fresh = type === "album" ? library.getAlbum(item.Name) : type === "artist" ? library.getArtist(item.Name) : null;
    return fresh || item;
  };

  closeCollection = () =>
    this.setState({ collectionOpen: false, collectionItem: null });

  openQueue = () => {
    this.setState({ queueOpen: true });
  };

  closeQueue = () => {
    this.setState({ queueOpen: false });
  };

  setPeopleOpen = peopleOpen => this.setState({ peopleOpen });

  setPartyOpen = partyOpen => this.setState({ partyOpen });

  setJoinQrOpen = joinQrOpen => this.setState({ joinQrOpen });

  setSettingsState = state => {
    this.setState({ settingsOpen: state });
  };

  setCollectionImage = (type, name, image) => {
    const { socket } = this.state;

    switch (type) {
      case "album":
        socket.emit("setAlbumImage", { name, image });
        break;
      case "artist":
        socket.emit("setArtistImage", { name, image });
        break;
    }
  };

  render() {
    let {
      tab,
      User,
      Library,
      loading,
      Queue,
      playing,
      nowPlayingOpen,
      contextOpen,
      contextItems,
      contextSelection,
      contextType,
      collectionOpen,
      collectionItem,
      collectionType,
      queueOpen,
      userID,
      users,
      speakers,
      peopleOpen,
      partyOpen,
      status,
      positionMs,
      positionReceivedAt,
      currentDuration,
      repeatState,
      volume,
      toast,
      statuses,
      chatUnread,
      whisperTo,
      profileId,
      pickerTracks,
      pickerTitle,
      poke,
      wiggleId,
      claim,
      settings,
      capabilities,
      skipVotes,
      selection,
      wide,
      panelTab
    } = this.state;

    const overlayOpen = nowPlayingOpen || contextOpen || collectionOpen || queueOpen || peopleOpen || partyOpen || this.state.settingsOpen || this.state.joinQrOpen || this.state.firstLoginOpen || !!profileId || !!pickerTracks;

    const context = {
      wide,
      User,
      Library,
      Queue,
      loading,
      contextOpen,
      openContextMenu: this.openContextMenu,
      openCollection: this.openCollection,
      openQueue: this.openQueue,
      isHost: isHostRole(User && User.role),
      openPeople: () => this.setPeopleOpen(true),
      openPartySettings: () => this.setPartyOpen(true),
      openJoinQr: () => this.setJoinQrOpen(true),
      speakers,
      socket: this.state.socket,
      settingsOpen: this.setSettingsState,
      notify: message => this.showToast({ message }),
      userID,
      users,
      statuses,
      known: this.state.known,
      userById: this.userById,
      rememberUsers: this.rememberUsers,
      openProfile: this.openProfile,
      openWhisper: this.openWhisper,
      whisperTo,
      setWhisperTo: whisperTo => this.setState({ whisperTo }),
      setChatUnread: chatUnread => this.state.chatUnread !== chatUnread && this.setState({ chatUnread }),
      openAddToPlaylist: this.openAddToPlaylist,
      wiggleId,
      settings,
      capabilities,
      skipVotes,
      setSetting: this.setSetting,
      mediaControls: this.state.mediaControls,
      setMediaControls: this.setMediaControls,
      desktopNotifications: this.state.desktopNotify,
      desktopNotificationsSupported: desktopNotifySupported(),
      setDesktopNotifications: this.setDesktopNotify,
      canPause: canPause(isHostRole(User && User.role), settings),
      playPause: this.playPause,
      overlayOpen,
      similarRequest: this.state.similarRequest,
      takeSimilarRequest: () => this.setState({ similarRequest: null }),
      selection: {
        active: selection.entries.length > 0,
        count: selection.entries.length,
        scope: selection.scope,
        entries: selection.entries,
        has: key => selection.entries.some(entry => entry.key === key),
        toggle: this.toggleSelected,
        range: this.rangeSelected,
        start: this.startSelection,
        selectAll: this.selectAllSelected,
        clear: this.clearSelection
      },
      currentDuration,
      repeatState,
      volume,
      playback: { status, playing, positionMs, receivedAt: positionReceivedAt, duration: currentDuration }
    };

    return (
      <div className={`mb-app ${wide ? "dt" : ""}`}>
        <AppContext.Provider value={context}>
          {this.state.kicked && <Removed />}

          <AnimatePresence>
            {toast && (
              <motion.div
                key={this.state.toastKey}
                className={`mb-toast-at mb-toast-${overlayOpen ? "screen" : selection.entries.length > 0 ? "select" : Queue && Queue.CurrentSong ? "mini" : "tabs"}`}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="mb-toast" role="status">
                  <span className="mb-toast-text">{toast}</span>
                  <button type="button" className="mb-toast-x" aria-label="Dismiss" onClick={() => this.setState({ toast: null })}><IoClose /></button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">{this.getTab()}</AnimatePresence>

          <AnimatePresence>
            <CollectionView
              key={collectionItem && `${collectionType}:${collectionItem.Name}`}
              open={collectionOpen}
              item={this.liveCollection(collectionItem, collectionType, Library)}
              close={this.closeCollection}
              type={collectionType}
              setImage={this.setCollectionImage}
            />
          </AnimatePresence>

          <ContextMenu
            open={contextOpen}
            items={contextItems}
            close={this.closeContextMenu}
            selected={contextSelection}
            type={contextType}
          />

          <AnimatePresence>
            {queueOpen && (
              <PlayingQueue
                key="queue"
                close={this.closeQueue}
                reorderQueue={this.reorderQueue}
                queue={this.state.Queue}
                playing={playing}
              />
            )}
          </AnimatePresence>

          {!collectionOpen && (
            <React.Fragment>
              <AnimatePresence>
                {nowPlayingOpen && (
                  <NowPlaying
                    volume={volume}
                    playing={playing}
                    ticking={status === "playing"}
                    positionMs={positionMs}
                    receivedAt={positionReceivedAt}
                    duration={currentDuration}
                    toggleNowPlaying={this.toggleNowPlaying}
                    key="nowplaying"
                  />
                )}
              </AnimatePresence>
              <AnimatePresence>
                {!wide && Queue && Queue.CurrentSong && !nowPlayingOpen && (
                  <MiniPlayer
                    key="miniplayer"
                    song={Queue.CurrentSong}
                    playing={playing}
                    positionMs={positionMs}
                    receivedAt={positionReceivedAt}
                    ticking={status === "playing"}
                    duration={currentDuration}
                    onOpen={this.openNowPlaying}
                    canPause={canPause(isHostRole(User && User.role), settings)}
                    onPlayPause={this.playPause}
                  />
                )}
              </AnimatePresence>
              {wide ? (
                <>
                  <Sidebar tab={tab} onChange={this.setSidebarTab} hidden={nowPlayingOpen} badges={{ [CHAT_TAB]: chatUnread }} />
                  <SidePanel
                    panelTab={panelTab}
                    onTab={this.setPanelTab}
                    onOpenNowPlaying={this.openNowPlaying}
                    ticking={status === "playing"}
                    reorderQueue={this.reorderQueue}
                    chatUnread={chatUnread}
                    hidden={nowPlayingOpen}
                  />
                </>
              ) : (
                <TabBar tab={tab} onChange={this.setTab} hidden={nowPlayingOpen} badges={{ [CHAT_TAB]: chatUnread }} />
              )}
              <AnimatePresence>
                {this.state.showScrollToTop && (
                  <ScrollToTop key={"scroller"} onClick={this.scrollToTop} />
                )}
              </AnimatePresence>
            </React.Fragment>
          )}

          {tab !== 0 && <BackClose onClose={() => this.setTab(0)} />}
          {selection.entries.length > 0 && <BackClose onClose={this.clearSelection} />}
          <SelectionBar />

          <AnimatePresence>
            {this.state.settingsOpen && <Settings key="settings" />}
            {peopleOpen && <People key="people" close={() => this.setPeopleOpen(false)} />}
            {partyOpen && <PartySettings key="party" close={() => this.setPartyOpen(false)} />}
            {this.state.joinQrOpen && <JoinQr key="joinqr" close={() => this.setJoinQrOpen(false)} />}
            {this.state.firstLoginOpen && <NewUser key="welcom" />}
          </AnimatePresence>

          <AnimatePresence>
            {profileId && <ProfileSheet key={`profile`} userId={profileId} onClose={() => this.setState({ profileId: null })} />}
            {pickerTracks && <AddToPlaylist key="picker" tracks={pickerTracks} title={pickerTitle} onClose={() => this.setState({ pickerTracks: null })} />}
            {claim && <HostClaim key="claim" result={claim} onClose={this.dismissClaim} />}
          </AnimatePresence>

          {poke && <PokeToast key={poke.key} from={poke.from} user={this.userById(poke.from)} onBack={this.pokeBack} onClose={() => this.setState({ poke: null })} />}
        </AppContext.Provider>
      </div>
    );
  }
}

// Menus and drawers close with history.back(), and the browser would restore whatever scroll that old entry had
if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";

const { pathname, search } = window.location;
const speakerFlag = new URLSearchParams(search).get("speaker") === "1";
const liteFlag = new URLSearchParams(search).get("lite") === "1";
const isTv = pathname.replace(/\/$/, "") === "/tv";
const hostSecret = (pathname.match(/^\/host\/([^/]+)\/?$/) || [])[1];
const linkCode = linkCodeFromPath(pathname);
const root = createRoot(document.getElementById("react-root"));

if (/^\/(speaker|tv)\/?$/.test(pathname)) {
  // /tv is the party screen; it only plays audio with ?speaker=1
  root.render(<Speaker tv={isTv} autostart={speakerFlag} lite={liteFlag} />);
} else {
  // ?speaker=1 on any page also makes it the speaker
  if (speakerFlag) new SpeakerClient({ socket: io(), name: "Browser" }).start();
  keepFocusVisible();
  root.render(<App hostSecret={hostSecret && decodeURIComponent(hostSecret)} linkCode={linkCode && cleanCode(decodeURIComponent(linkCode))} />);
}

export { AppContext };
