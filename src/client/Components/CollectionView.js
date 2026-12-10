import { IoChevronBack, IoEllipsisHorizontal, IoList } from "react-icons/io5";
import React, { Component } from "react";
import { AppContext } from "../AppContext";
import Loader from "./Loader";
import { motion } from "motion/react";
import { Header } from "../Components/WrapperComponents";
import SongRow from "./SongRow";
import "./collection.css";

class CollectionView extends Component {
  constructor(props) {
    super(props);

    this.state = {
      image: null
    };
  }

  variants = {
    hidden: {
      y: 50,
      opacity: 0,
      transition: {
        y: { stiffness: 1000 }
      }
    },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        y: { stiffness: 1000, velocity: -100 }
      }
    }
  };

  base64encode(file) {
    return new Promise((res, rej) => {
      var reader = new FileReader();
      reader.onloadend = function() {
        res(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  attachFileInput = () => {
    if (!this.state.eventListenerAdded) {
      this.fileInput = document.getElementById("image-input");
      const reactThis = this;
      const { type, item, setImage } = this.props;
      if (this.fileInput) {
        this.setState({ eventListenerAdded: true });
        this.fileInput.addEventListener("change", async function() {
          if (this.files && this.files[0]) {
            const base64 = await reactThis.base64encode(this.files[0]);
            reactThis.setState({
              image: base64
            });

            setImage(type, item.Name, base64);
          }
        });
        this.forceUpdate();
      }
    }
  };

  componentDidMount() {
    this.attachFileInput();
  }

  componentDidUpdate() {
    this.attachFileInput();
  }

  render() {
    let { item, type, open, close } = this.props;

    if (!open) {
      return <React.Fragment />;
    }

    let sub = item.Artist;

    if (type === "artist") sub = "";

    const image = this.state.image || item.Image;

    return (
      <AppContext.Consumer>
        {context =>
          context.loading ? (
            <div className="cv"><Loader /></div>
          ) : (
            <motion.div
              className="cv"
              variants={this.variants}
              initial="hidden"
              animate="visible"
              exit="hidden"
            >
              <div className="cv-bg" style={{ backgroundImage: `url("${image}")` }} />
              <div className="cv-scroll">
                <div className="cv-bar">
                  <button type="button" className="cv-btn" aria-label="Back" onClick={close}>
                    <IoChevronBack />
                  </button>
                  <button type="button" className="cv-btn" aria-label="More" onClick={() => context.openContextMenu(item, type)}>
                    <IoEllipsisHorizontal />
                  </button>
                </div>
                <div className="cv-hero">
                  <div
                    className={`cv-cover ${type === "artist" ? "cv-round" : ""}`}
                    role="button"
                    aria-label="Change picture"
                    onClick={this.fileInput ? () => this.fileInput.click() : undefined}
                    style={{ backgroundImage: `url("${image}")` }}
                    key={image}
                  />
                  <Header className="cv-name">{item.Name}</Header>
                  {sub && <div className="cv-sub">{sub}</div>}
                  <button type="button" className="mb-button mb-button-primary cv-add" onClick={() => context.Queue && context.Queue.AddSongsToQueue(item.Songs)}>
                    <IoList /> Add all to queue
                  </button>
                </div>
                <div className="cv-songs">
                  {item.Songs.map((song, index) => (
                    <SongRow key={index} song={song} type="song" />
                  ))}
                </div>
              </div>
              <input
                id="image-input"
                type="file"
                accept="image/*"
                hidden
              />
            </motion.div>
          )
        }
      </AppContext.Consumer>
    );
  }
}

export { CollectionView };
export default CollectionView;
