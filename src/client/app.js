import { IoAddCircleOutline, IoChevronUp, IoDisc, IoHome, IoList, IoMic, IoMusicalNote, IoRemoveCircleOutline, IoSearch, IoShareSocial } from "react-icons/io5";
import React, { Component } from "react";
import { createRoot } from "react-dom/client";
import Speaker from "./Speaker/Speaker";
import { SpeakerClient } from "./Speaker/SpeakerClient";
import "./Components/ui.css";
import "loaders.css/loaders.css";
import { AppContext } from "./AppContext";
import { createSilentAudioUrl } from "./silence";
import Dexie from 'dexie';
import { SegmentedControl } from "./Components/ui";
import IconButton from "./Components/IconButton";
import io from "socket.io-client";

import Home from "./Home/Home";
import NowPlaying from "./NowPlaying/NowPlaying";

import Library from "./View Models/Library";
import Queue from "./View Models/Queue";
import Artists from "./Artists/Artists";
import Albums from "./Albums/Albums";
import Songs from "./Songs/Songs";
import Search from "./Search/Search";
import NewUser from "./NewUser/NewUser";

import { AnimatePresence, motion } from "motion/react";
import ContextMenu from "./Components/ContextMenu";
import CollectionView from "./Components/CollectionView";
import { Header } from "./Components/WrapperComponents";
import { YouveBeenKicked } from "./Settings/KickUser";
import PlayingQueue from "./NowPlaying/PlayingQueueDragnDrop";
import ScrollToTop from "./Components/ScrollToTop";
import Settings from "./Settings/Settings";

//"./View Models/YouTubeSearch.json"

//const Results = require("./View Models/YouTubeSearch.json");

const styles = {
  tabbar: {
    position: "fixed",
    background: "#efefef",
    zIndex: 21,
    paddingBottom: 2.5,
    bottom: 0,
    left: 0,
    right: 0
  },
  nowPlaying: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    background: "#FFF",
    WebkitBoxShadow: "rgba(0, 0, 0, 0.3) 0px -11px 20px 0px",
    MozBoxShadow: "rgba(0, 0, 0, 0.3) 0px -11px 20px 0px",
    boxShadow: "rgba(0, 0, 0, 0.3) 0px -11px 20px 0px"
  },
  nowPlayingClosed: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    width: "100%",
    padding: "10px 10px 62px 10px"
  },
  nowPlayingText: { fontSize: "1em", fontWeight: "100" },
  toast: {
    position: "fixed",
    top: 10,
    left: 10,
    right: 10,
    zIndex: 60,
    background: "#b3261e",
    color: "white",
    padding: "12px 16px",
    borderRadius: 12,
    fontFamily: "'Raleway', sans-serif",
    boxShadow: "0 4px 16px rgba(0,0,0,0.35)"
  }
};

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

  componentDidUpdate(prevProps, prevState) {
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

  attemptKick = ({ userKicked, Kicker }) => {
    if (userKicked === this.state.userID) {
      this.setState({
        kicked: true,
        kickedBy: Kicker
      });
    }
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
    if (this.htmlNode.scrollTop > 50) {
      this.setState({ showScrollToTop: true });
    } else {
      this.setState({ showScrollToTop: false });
    }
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

  showToast = ({ message }) => {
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

  presence = ({ users }) => this.setState({ users });

  // The position is only a snapshot: NowPlaying adds the time since positionReceivedAt while playing
  playback = ({ status, playing, positionMs, durationMs, volume }) => {
    this.setState({
      status,
      playing,
      positionMs,
      positionReceivedAt: performance.now(),
      currentDuration: durationMs / 1000,
      volume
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

        navigator.mediaSession.setActionHandler('previoustrack', () => this.state.socket.emit("prevTrack"));
        navigator.mediaSession.setActionHandler('nexttrack', () => this.state.socket.emit("nextTrack"));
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

  toggleNowPlaying = () => {
    this.setState(s => ({ nowPlayingOpen: !s.nowPlayingOpen }));
    this.state.socket.emit("getupdate");
  };

  getTab = () => {
    switch (this.state.tab) {
      case 0:
        return (
          <AnimateTabChange animating={this.setAnimating} key="home">
            <Home toggleNowPlaying={this.toggleNowPlaying} />
          </AnimateTabChange>
        );
      case 1:
        return (
          <AnimateTabChange animating={this.setAnimating} key="artists">
            <Artists />
          </AnimateTabChange>
        );
      case 2:
        return (
          <AnimateTabChange animating={this.setAnimating} key="albums">
            <Albums />
          </AnimateTabChange>
        );
      case 3:
        return (
          <AnimateTabChange animating={this.setAnimating} key="songs">
            <Songs />
          </AnimateTabChange>
        );
      case 4:
        return (
          <AnimateTabChange animating={this.setAnimating} key="search">
            <Search />
          </AnimateTabChange>
        );
    }
  };

  navbarItems = () => [
    <IconButton
      label="Home"
      id="home"
      icon={IoHome}
      color={this.state.tab === 0 ? "black" : "#7d7d7d"}
      onClick={() => this.setTab(0)}
    />,
    <IconButton
      label="Artists"
      id="artists"
      icon={IoMic}
      color={this.state.tab === 1 ? "black" : "#7d7d7d"}
      onClick={() => this.setTab(1)}
    />,
    <IconButton
      label="Albums"
      id="albums"
      icon={IoDisc}
      color={this.state.tab === 2 ? "black" : "#7d7d7d"}
      onClick={() => this.setTab(2)}
    />,
    <IconButton
      label="Songs"
      id="songs"
      icon={IoMusicalNote}
      color={this.state.tab === 3 ? "black" : "#7d7d7d"}
      onClick={() => this.setTab(3)}
    />,
    <IconButton
      label="Search"
      id="search"
      icon={IoSearch}
      color={this.state.tab === 4 ? "black" : "#7d7d7d"}
      onClick={() => this.setTab(4)}
    />
  ];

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

    items.map(item => { });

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

  openWelcomePage = () => {
    this.setState({ firstLoginOpen: true });
  };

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
      identify: this.openWelcomePage,
      socket: this.state.socket,
      settingsOpen: this.setSettingsState,
      sources,
      userID,
      users,
      currentDuration,
      repeatState,
      volume
    };

    return (
      <div onClick={this.setUpNotification}>
        <AppContext.Provider value={context}>
          {this.state.kicked && (
            <YouveBeenKicked kickedBy={this.state.kickedBy} />
          )}

          {toast && (
            <div style={styles.toast} onClick={() => this.setState({ toast: null })}>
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
              {Queue && Queue.Array.length > 0 && (
                <motion.div
                  style={{
                    ...styles.tabbar,
                    ...styles.nowPlaying
                  }}
                  key="nowPlayingContainer"
                  initial={{
                    zIndex: 20
                  }}
                  animate={{
                    top: nowPlayingOpen ? 0 : "unset",
                    zIndex: nowPlayingOpen ? 22 : 20
                  }}
                >
                  {nowPlayingOpen ? (
                    <NowPlaying
                      volume={volume}
                      playing={playing}
                      ticking={status === "playing"}
                      positionMs={positionMs}
                      receivedAt={positionReceivedAt}
                      duration={currentDuration}
                      toggleNowPlaying={this.toggleNowPlaying}
                      key="open"
                    />
                  ) : (
                      <div
                        onClick={this.toggleNowPlaying}
                        key="closed"
                        style={styles.nowPlayingClosed}
                      >
                        <Header style={styles.nowPlayingText}>Now Playing</Header>
                        <IoChevronUp fontSize={"1em"} color={"black"} />
                      </div>
                    )}
                </motion.div>
              )}
              <div style={styles.tabbar}>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{
                    scaleY: nowPlayingOpen ? 0 : 1,
                    opacity: nowPlayingOpen ? 0 : 1
                  }}
                >
                  <SegmentedControl
                    items={this.navbarItems()}
                    selectedItemIndex={tab}
                    onChange={({ activeIndex }) => this.setTab(activeIndex)}
                  />
                </motion.div>
              </div>
              <AnimatePresence>
                {this.state.showScrollToTop && (
                  <ScrollToTop key={"scroller"} onClick={this.scrollToTop} />
                )}
              </AnimatePresence>
            </React.Fragment>
          )}

          <AnimatePresence>
            {this.state.settingsOpen && <Settings key="settings" />}
            {this.state.firstLoginOpen && <NewUser key="welcom" />}
          </AnimatePresence>
        </AppContext.Provider>
      </div>
    );
  }
}

const { pathname, search } = window.location;
const speakerFlag = new URLSearchParams(search).get("speaker") === "1";
const root = createRoot(document.getElementById("react-root"));

if (/^\/(speaker|tv)\/?$/.test(pathname)) {
  // /tv renders the speaker page for now
  root.render(<Speaker autostart={speakerFlag} />);
} else {
  // ?speaker=1 on any page also makes it the speaker
  if (speakerFlag) new SpeakerClient({ socket: io(), name: "Browser" }).start();
  root.render(<App />);
}

export { AppContext };
