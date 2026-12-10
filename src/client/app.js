import { IoAddCircleOutline, IoDisc, IoList, IoMic, IoMusicalNote, IoRemoveCircleOutline, IoShareSocial } from "react-icons/io5";
import React, { Component } from "react";
import { createRoot } from "react-dom/client";
import Speaker from "./Speaker/Speaker";
import { SpeakerClient } from "./Speaker/SpeakerClient";
import "./theme.css";
import "./Components/ui.css";
import { AppContext } from "./AppContext";
import { createSilentAudioUrl } from "./silence";
import Dexie from 'dexie';
import TabBar from "./Components/TabBar";
import MiniPlayer from "./Components/MiniPlayer";
import { applyAccent, getAccent } from "./Components/accent";
import io from "socket.io-client";

import Home from "./Home/Home";
import NowPlaying from "./NowPlaying/NowPlaying";

import Library from "./View Models/Library";
import Queue from "./View Models/Queue";
import LibraryScreen from "./Library/Library";
import History from "./History/History";
import Search from "./Search/Search";
import NewUser from "./NewUser/NewUser";

import { AnimatePresence, motion } from "motion/react";
import ContextMenu from "./Components/ContextMenu";
import CollectionView from "./Components/CollectionView";
import People from "./People/People";
import Removed from "./People/Removed";
import { canEditSong, isHostRole } from "./Components/permissions";
import PlayingQueue from "./NowPlaying/PlayingQueueDragnDrop";
import ScrollToTop from "./Components/ScrollToTop";
import Settings from "./Settings/Settings";
import JoinQr from "./Party/JoinQr";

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

    this.state = {
      tab: 0,
      User: {
        user: undefined,
        avatarVersion: undefined
      },
      sources: { deezer: true, spotify: { on: false } },
      Queue: null,
      Library: null,
      loading: false,
      animating: false,
      nowPlayingOpen: false,
      contextOpen: false,
      contextItems: [],
      collectionOpen: false,
      collectionItem: null,
      collectionType: "",
      queueOpen: false,
      showScrollToTop: false,
      playing: false,
      socket: io(),
      firstLoginOpen: false,
      settingsOpen: false,
      users: [],
      speakers: [],
      peopleOpen: false,
      joinQrOpen: false,
      userID: null,
      kicked: false,
      status: "idle",
      positionMs: 0,
      positionReceivedAt: performance.now(),
      currentDuration: 0,
      repeatState: false,
      volume: 100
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

    let userID = await window.db.user.toArray();

    if (!userID || userID.length < 1) {
      userID = uuidv4();
      window.db.user.put({ ID: userID });
    } else {
      userID = userID.reduce((acc, row) => row).ID;
    }

    //Attempt login
    this.setState({ userID });
    this.state.socket.emit("init", { id: userID });

    //Set up event listeners
    this.state.socket.on("queue:state", this.queueState);
    this.state.socket.on("presence", this.presence);
    this.state.socket.on("playback", this.playback);
    this.state.socket.on("init", this.handleLogIn);
    this.state.socket.on("reloadLibrary", this.reloadLibrary);
    this.state.socket.on("kicked", this.attemptKick);
    this.state.socket.on("toast", this.showToast);
    // Events sent on connect may have arrived before the listeners were attached
    this.state.socket.emit("getupdate");
    // After a dropped connection the server has forgotten who this is
    this.state.socket.io.on("reconnect", () => this.state.socket.emit("init", { id: userID }));
  };

  attemptKick = ({ userKicked }) => {
    if (userKicked === this.state.userID) this.setState({ kicked: true });
  };

  reloadLibrary = songs => {
    const library = new Library(songs, []);
    this.setState({ Library: library });
  };

  handleLogIn = data => {
    if (!data.loggedIn) {
      this.setState({ firstLoginOpen: true });
    } else {
      this.setState({
        User: data.User,
        firstLoginOpen: false,
        Library: data.hasOwnProperty("library")
          ? new Library(data.library, [])
          : this.state.Library,
        loading: false,
        sources: data.sources || this.state.sources
      });
    }
  };

  scrollEvent = e => {
    const show = this.htmlNode.scrollTop > 50;
    if (show !== this.state.showScrollToTop) this.setState({ showScrollToTop: show });
  };

  scrollToTop = () => {
    this.setState({ showScrollToTop: false });
    this.htmlNode.scrollTo(0, 0);
  };

  setTab = tab => this.setState({ tab });

  setAnimating = () => {
    document.body.style.overflow = "hidden";

    setTimeout(() => (document.body.style.overflow = "unset"), 500);
  };

  showToast = ({ message, type }) => {
    // Info toasts announce role changes; ask for fresh state in case presence was missed
    if (type === "info") this.state.socket.emit("getupdate");
    clearTimeout(this.toastTimer);
    this.setState({ toast: message });
    this.toastTimer = setTimeout(() => this.setState({ toast: null }), 5000);
  };

  queueState = ({ queue, currentSong, repeat }) => {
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
      return { users, User, peopleOpen: state.peopleOpen && isHostRole(User && User.role) };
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

  audioTag = null;
  setUpNotification = () => {
    if (!this.audioTag && navigator.mediaSession) {
      this.audioTag = document.createElement('audio');
      document.body.appendChild(this.audioTag);
      // Looping silence keeps the browser's media notification (lock-screen controls) alive.
      this.audioTag.src = createSilentAudioUrl();
      this.audioTag.loop = true;
      this.audioTag.play().catch(() => {});
    }
  }

  richMediaNotification = () => {
    if (this.audioTag && navigator.mediaSession && window.MediaMetadata) {

      let { playing } = this.state;
      playing ? this.audioTag.play().catch(() => {}) : this.audioTag.pause()
      let song = this.state.Queue && this.state.Queue.CurrentSong;
      
      if (song && (!navigator.mediaSession.metadata || song.Name !== navigator.mediaSession.metadata.title)) {
        try {
          const meta = { title: song.Name || "", artist: song.Artist || "", album: song.Album || "" };
          if (song.Image) meta.artwork = [{ src: new URL(song.Image, window.location.href).href }];
          navigator.mediaSession.metadata = new MediaMetadata(meta);
        } catch (err) {
          navigator.mediaSession.metadata = null;
        }

        navigator.mediaSession.playbackState = playing ? "playing" : "paused"

        const hostOnly = action => () => isHostRole(this.state.User && this.state.User.role) && this.state.socket.emit(action);
        navigator.mediaSession.setActionHandler('previoustrack', hostOnly("prevTrack"));
        navigator.mediaSession.setActionHandler('nexttrack', hostOnly("nextTrack"));
        navigator.mediaSession.setActionHandler('play', () => { this.audioTag.play().catch(() => {}); this.state.socket.emit("playpause") });
        navigator.mediaSession.setActionHandler('pause', () => { this.audioTag.pause(); this.state.socket.emit("playpause") });
      }
    }
  }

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
          <AnimateTabChange animating={this.setAnimating} key="history">
            <History />
          </AnimateTabChange>
        );
    }
  };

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
            key: "share",
            title: "Share",
            onClick: () => {
              console.log("Share");
              this.closeContextMenu();
            },
            icon: IoShareSocial
          }
        ];
      case "queue":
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
            key: "share",
            title: "Share",
            onClick: () => {
              console.log("Share");
              this.closeContextMenu();
            },
            icon: IoShareSocial
          }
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
            key: "share",
            title: "Share",
            onClick: () => {
              console.log("Share");
              this.closeContextMenu();
            },
            icon: IoShareSocial
          }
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

  closeCollection = () =>
    this.setState({ collectionOpen: false, collectionItem: null });

  openQueue = () => {
    this.setState({ queueOpen: true });
  };

  closeQueue = () => {
    this.setState({ queueOpen: false });
  };

  setPeopleOpen = peopleOpen => this.setState({ peopleOpen });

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
      sources,
      userID,
      users,
      speakers,
      peopleOpen,
      status,
      positionMs,
      positionReceivedAt,
      currentDuration,
      repeatState,
      volume,
      toast
    } = this.state;

    const context = {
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
      openJoinQr: () => this.setJoinQrOpen(true),
      speakers,
      socket: this.state.socket,
      settingsOpen: this.setSettingsState,
      notify: message => this.showToast({ message }),
      sources,
      userID,
      users,
      currentDuration,
      repeatState,
      volume,
      playback: { status, playing, positionMs, receivedAt: positionReceivedAt, duration: currentDuration }
    };

    return (
      <div onClick={this.setUpNotification}>
        <AppContext.Provider value={context}>
          {this.state.kicked && <Removed />}

          {toast && (
            <div className="mb-toast" role="status" onClick={() => this.setState({ toast: null })}>
              {toast}
            </div>
          )}

          <AnimatePresence mode="wait">{this.getTab()}</AnimatePresence>

          <AnimatePresence>
            <CollectionView
              key={JSON.stringify(collectionItem)}
              open={collectionOpen}
              item={collectionItem}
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
                {Queue && Queue.CurrentSong && !nowPlayingOpen && (
                  <MiniPlayer
                    key="miniplayer"
                    song={Queue.CurrentSong}
                    playing={playing}
                    positionMs={positionMs}
                    receivedAt={positionReceivedAt}
                    ticking={status === "playing"}
                    duration={currentDuration}
                    onOpen={this.openNowPlaying}
                    onPlayPause={() => Queue.PlayPause()}
                  />
                )}
              </AnimatePresence>
              <TabBar tab={tab} onChange={this.setTab} hidden={nowPlayingOpen} />
              <AnimatePresence>
                {this.state.showScrollToTop && (
                  <ScrollToTop key={"scroller"} onClick={this.scrollToTop} />
                )}
              </AnimatePresence>
            </React.Fragment>
          )}

          <AnimatePresence>
            {this.state.settingsOpen && <Settings key="settings" />}
            {peopleOpen && <People key="people" close={() => this.setPeopleOpen(false)} />}
            {this.state.joinQrOpen && <JoinQr key="joinqr" close={() => this.setJoinQrOpen(false)} />}
            {this.state.firstLoginOpen && <NewUser key="welcom" />}
          </AnimatePresence>
        </AppContext.Provider>
      </div>
    );
  }
}

const { pathname, search } = window.location;
const speakerFlag = new URLSearchParams(search).get("speaker") === "1";
const isTv = pathname.replace(/\/$/, "") === "/tv";
const root = createRoot(document.getElementById("react-root"));

if (/^\/(speaker|tv)\/?$/.test(pathname)) {
  // /tv is the party screen; it only plays audio with ?speaker=1
  root.render(<Speaker tv={isTv} autostart={speakerFlag} />);
} else {
  // ?speaker=1 on any page also makes it the speaker
  if (speakerFlag) new SpeakerClient({ socket: io(), name: "Browser" }).start();
  root.render(<App />);
}

export { AppContext };
