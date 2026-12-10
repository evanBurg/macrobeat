import { IoChevronBack, IoCloseCircle, IoList, IoPause, IoPlay, IoPlaySkipBack, IoPlaySkipForward } from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import Loader from "../Components/Loader";
import { motion } from "motion/react";
import { Header, Text, Mask } from "../Components/WrapperComponents";
import TimeFormat from 'hh-mm-ss';
import "./Slider.css";

const styles = {
  container: {
    marginBottom: "0.6em",
    display: "flex",
    flexDirection: "column",
    width: "100vw",
    justifyContent: "center",
    alignItems: "flex-start"
  },
  headerContainer: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100vw",
    textAlign: "center",
    alignItems: "center",
    marginBottom: "0.5em",
    marginTop: "0.5em"
  },
  headingText: {
    fontSize: "1.9em",
    fontWeight: "400",
    color: "#333"
  },
  infoContainer: {
    display: "flex",
    flexDirection: "column",
    width: "100vw",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15
  },
  scrubbingContainer: {
    display: "flex",
    flexDirection: "row",
    width: "100vw",
    justifyContent: "space-between",
    textAlign: "center",
    alignItems: "center",
    marginTop: "1.5em",
    marginBottom: "1.5em"
  },
  controlsContainer: {
    display: "flex",
    flexDirection: "row",
    width: "100vw",
    justifyContent: "space-around",
    textAlign: "center",
    alignItems: "center",
    marginBottom: "1.5em"
  },
  loaderContainer: {
    width: "100%",
    margin: 25,
    height: "10em",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    verticalAlign: "middle",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15
  },
  waveFormContainer: {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around"
  },
  waveFormPoint: {
    width: "0.4em",
    borderRadius: 100,
    backgroundColor: "#7b8494",
    margin: "0.15em",
    padding: "0.04em",
    transition: "all 0.6s"
  },
  recordCenterContainer: {
    width: 25,
    height: 25,
    left: "5.8rem",
    top: "5.8rem",
    position: "absolute",
    zIndex: 23
  },
  recordCenter: {
    backgroundColor: "rgb(255, 255, 255)",
    width: 25,
    height: 25
  },
  trackName: {
    fontSize: "1.3em",
    textAlign: "center",
    fontWeight: "500",
    padding: "0 0.8em 0.1em 0.8em",
    color: "#333"
  },
  artistName: {
    fontSize: "1.2em",
    fontWeight: "100",
    color: "#333",
    textAlign: "center",
    padding: "0.3em"
  },
  timeText: {
    color: "#333",
    fontWeight: "500",
    fontSize: "1em"
  },
  nextContainer: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#efefef",
    height: "4em",
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  nextText: { color: "#3f4e75", fontWeight: "500", margin: "1em" },
  volumeContainer: {
    position: 'relative',
    width: '100%',
    marginLeft: '0.2rem',
    marginTop: 50
  },
  volumeDownIcon: {
    marginLeft: 5,
    marginTop: -6,
    position: 'absolute',
    color: '#333'
  },
  volumeTrack: {
    position: 'absolute',
    left: 24,
    margin: '0 auto',
    height: 5,
    width: '85vw',
    background: '#333',
    borderRadius: 15
  },
  volumeProgress: {
    height: 5,
    position: 'absolute',
    border: 'none',
    borderRadius: 10,
    background: '#4174d0',
    outline: 'none'
  },
  slider: {
    width: '85vw',
    height: 5,
    position: 'absolute',
    border: 'none',
    borderRadius: 10,
    outline: 'none'
  },
  volumeUpIcon: {
    marginRight: -17,
    right: '1.9rem',
    marginTop: -6,
    position: 'absolute',
    color: '#333'
  }
};

class WaveForm extends Component {
  state = {
    heights: []
  };

  normalize = (val, max, min) => ((val - min) / (max - min));

  getRandomHeight = () => Math.floor(Math.random() * 50) + 10;

  getColour = (column) => {
    const currentTimestamp = this.normalize(this.props.timestamp, this.props.duration, 0);
    const currentColumn = this.normalize(column, this.props.columns, 0);
    const colour = currentColumn <= currentTimestamp ? "#4174d0" : "#333";
    return colour;
  }

  generateHeights = () => {
    let heights = [];
    for (let i = 0; i < this.props.columns; i++) {
      heights.push(this.getRandomHeight());
    }

    //Always make sure there is one of the full height so that the container doesnt change size
    heights[Math.round(heights.length / 2)] = 65;

    this.setState({ heights });
  };

  interval = null;

  startLoop = () => {
    this.interval = setInterval(this.generateHeights, 600);
  };

  endLoop = () => {
    clearInterval(this.interval);
    this.generateHeights();
  };

  componentDidMount() {
    this.generateHeights();
    if (this.props.playing) {
      this.startLoop();
    }
  }

  componentWillUnmount() {
    clearInterval(this.interval);
  }

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.columns !== this.props.columns) {
      this.generateHeights();
    }

    if (prevProps.playing !== this.props.playing) {
      if (this.props.playing) {
        this.startLoop();
      } else {
        this.endLoop();
      }
    }
  }

  render = () => (
    <div style={styles.waveFormContainer}>
      {this.state.heights.map((height, i) => (
        <div
          key={i}
          style={{
            height: `${height}px`,
            ...styles.waveFormPoint,
            backgroundColor: this.getColour(i)
          }}
        />
      ))}
    </div>
  );
}

class Record extends Component {
  constructor(props) {
    super(props);

    this.state = {
      loading: true,
      colour: "#efefef"
    };
  }

  getColour = async url => {
    this.setState({ loading: true });

    //Actual fetch

    this.setState({ loading: false });
    return "rgba(183, 93, 41, 0.64)";
  };

  componentDidMount = async () => {
    this.setState({
      color: await this.getColour(this.props.image)
    });
  };

  componentDidUpdate = async (pProps, pState) => {
    if (pProps.image !== this.props.image) {
      this.setState({
        color: await this.getColour(this.props.image)
      });
    }
  };

  render() {
    if (this.state.loading) {
      return (
        <div style={styles.loaderContainer}>
          <Loader type="ball-scale" color="black" />
        </div>
      );
    }

    return (
      <div style={{ position: "relative", padding: "1em" }}>
        <Mask style={styles.recordCenterContainer}>
          <div style={styles.recordCenter} />
        </Mask>
        <motion.div
          key={this.props.image}
          style={{
            backgroundColor: "white",
            backgroundImage: `url(${this.props.image})`,
            backgroundPosition: "center",
            backgroundSize: "cover",
            backgroundRepeat: "no-repeat",
            boxShadow: `rgba(0, 0, 0, 0.64) 0px 0px 30px 0px`,
            height: 175,
            width: 175,
            borderRadius: 175 / 2
          }}
          initial={{ rotate: 0 }}
          animate={{ rotate: this.props.playing ? 360 : 0 }}
          transition={{
            type: "tween",
            loop: Infinity,
            repeatDelay: 0,
            duration: 15,
            ease: "linear"
          }}
        />
      </div>
    );
  }
}

class NowPlaying extends Component {
  constructor(props) {
    super(props);

    this.state = {
      volume: props.volume,
      timestamp: this.getTimestamp()
    }
  }

  // Server position plus the time since it arrived, so the bar moves between heartbeats
  getTimestamp = () => {
    const { positionMs, receivedAt, ticking, duration } = this.props;
    const ms = positionMs + (ticking ? performance.now() - receivedAt : 0);
    return duration > 0 ? Math.min(ms / 1000, duration) : ms / 1000;
  };

  tick = () => this.setState({ timestamp: this.getTimestamp() });

  timer = null;

  startTimer = () => {
    if (!this.timer) this.timer = setInterval(this.tick, 250);
  };

  stopTimer = () => {
    clearInterval(this.timer);
    this.timer = null;
  };

  componentDidMount() {
    if (this.props.ticking) this.startTimer();
  }

  componentWillUnmount() {
    this.stopTimer();
  }

  getImage = context => {
    if (
      !context ||
      !context.Queue ||
      context.Queue.Empty ||
      !context.Queue.CurrentSong
    ) {
      return "";
    }

    return context.Queue.CurrentSong.Image;
  };

  getTitle = context => {
    if (
      !context ||
      !context.Queue ||
      context.Queue.Empty ||
      !context.Queue.CurrentSong
    ) {
      return "";
    }

    if (context.Queue.CurrentSong.Name.length > 30) {
      return context.Queue.CurrentSong.Name.substr(0, 27) + "...";
    }

    return context.Queue.CurrentSong.Name;
  };

  getArtist = context => {
    if (
      !context ||
      !context.Queue ||
      context.Queue.Empty ||
      !context.Queue.CurrentSong
    ) {
      return "";
    }

    if (context.Queue.CurrentSong.Artist.length > 20) {
      return context.Queue.CurrentSong.Artist.substr(0, 17) + "...";
    }

    return context.Queue.CurrentSong.Artist;
  };

  getNext = context => {
    if (
      !context ||
      !context.Queue ||
      context.Queue.Empty ||
      !context.Queue.NextSong
    ) {
      return "";
    }

    if (context.Queue.NextSong.Name.length >= 20) {
      return context.Queue.NextSong.Name.substr(0, 17) + "...";
    }

    return context.Queue.NextSong.Name;
  };

  getViewport = () => {
    const w = window,
      d = document,
      e = d.documentElement,
      g = d.getElementsByTagName("body")[0],
      x = w.innerWidth || e.clientWidth || g.clientWidth,
      y = w.innerHeight || e.clientHeight || g.clientHeight;

    return { width: x, height: y };
  };

  setVolume = e => {
    this.setState({
      volume: e.target.value
    })
  };

  sendVolume = (ctx) => {
    ctx.socket.emit('volume', this.state.volume)
  };

  componentDidUpdate(prevProps, prevState) {
    if (prevProps.volume !== this.props.volume) {
      this.setState({
        volume: this.props.volume
      })
    }

    if (prevProps.receivedAt !== this.props.receivedAt || prevProps.duration !== this.props.duration || prevProps.ticking !== this.props.ticking) {
      this.tick();
    }

    if (prevProps.ticking !== this.props.ticking) {
      this.props.ticking ? this.startTimer() : this.stopTimer();
    }
  }


  render() {
    const { width, height } = this.getViewport();

    return (
      <AppContext.Consumer>
        {context =>
          context.loading ? (
            <div style={styles.loaderContainer}>
              <Loader type="ball-scale" color="black" />
            </div>
          ) : (
              <div style={styles.container}>
                <div style={styles.headerContainer}>
                  <div style={{ padding: "0.5em" }}>
                    <IoChevronBack
                      fontSize="1.75em"
                      color="#333"
                      onClick={this.props.toggleNowPlaying}
                    />
                  </div>
                  <Header style={styles.headingText}>Now Playing</Header>
                  <div style={{ padding: "0.5em" }}>
                    <IoList fontSize="1.75em" color="#333" onClick={context.openQueue} />
                  </div>
                </div>
                <div style={styles.container}>
                  <div style={styles.infoContainer}>
                    <Record key={this.props.playing} image={this.getImage(context)} playing={this.props.duration > 0 && this.props.playing} />
                    <Header style={styles.trackName}>
                      {this.getTitle(context)}
                    </Header>
                    <Header style={styles.artistName}>
                      {this.getArtist(context)}
                    </Header>

                    <div style={styles.scrubbingContainer}>
                      <div style={{ padding: "0.8em" }}>
                        <Text style={styles.timeText}>{TimeFormat.fromS(Math.floor(this.state.timestamp), 'mm:ss') || "4:52"}</Text>
                      </div>
                      <WaveForm columns={Math.floor(width / 22)} duration={this.props.duration} timestamp={this.state.timestamp} playing={this.props.duration > 0 && this.props.playing} />
                      <div style={{ padding: "0.8em" }}>
                        <Text style={styles.timeText}>{TimeFormat.fromS(Math.floor(this.props.duration), 'mm:ss') || "4:52"}</Text>
                      </div>
                    </div>
                  </div>
                  <div>
                    <div style={styles.controlsContainer}>
                      <IoPlaySkipBack
                        fontSize="2.2em"
                        color="#333"
                        onClick={() => context.Queue.LastTrack()}
                      />
                      {(this.props.duration > 0 && this.props.playing) ? (
                        <IoPause
                          fontSize="4.75em"
                          color="#333"
                          onClick={() => context.Queue.PlayPause()}
                        />
                      ) : this.props.duration > 0 ? (
                        <IoPlay
                          fontSize="4.75em"
                          color="#333"
                          onClick={() => context.Queue.PlayPause()}
                        />
                      ) : (
                            <IoCloseCircle
                              fontSize="4.75em"
                              color="#929CAF"
                              rotate
                            />
                          )}
                      <IoPlaySkipForward
                        fontSize="2.2em"
                        color="#333"
                        onClick={() => context.Queue.SkipTrack()}
                      />
                    </div>

                    <div style={styles.volumeContainer}>
                      <i style={styles.volumeDownIcon} className="fa fa-volume-down" />

                      <div style={styles.volumeTrack}>
                        <div style={{
                          width: this.state.volume + '%',
                          ...styles.volumeProgress
                        }} />
                        <input
                          style={styles.slider}
                          type="range"
                          min={0} max={100}
                          value={this.state.volume}
                          step={1}
                          onChange={this.setVolume}
                          onTouchEnd={() => this.sendVolume(context)}
                          onDragEnd={() => this.sendVolume(context)}
                          onMouseUp={() => this.sendVolume(context)}
                        />
                      </div>

                      <i style={styles.volumeUpIcon} className="fa fa-volume-up" />
                    </div>
                  </div>
                </div>
                {height > 607 && (
                  <div style={styles.nextContainer} onClick={context.openQueue}>
                    <Text style={styles.nextText}>Next Track</Text>

                    <Text style={styles.nextText}>{this.getNext(context)}</Text>
                  </div>
                )}
              </div>
            )
        }
      </AppContext.Consumer>
    );
  }
}

export default NowPlaying;
