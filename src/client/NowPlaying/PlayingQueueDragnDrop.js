import { IoChevronDown, IoClose, IoMusicalNotes, IoReorderTwo, IoRepeat, IoShuffle } from "react-icons/io5";
import React, { useEffect, useState } from "react";
import { Droppable, Draggable, DragDropContext } from "@hello-pangea/dnd";
import { AppContext } from "../AppContext";
import { motion } from "motion/react";
import { avatarUrl } from "../Components/avatar";
import { DEFAULT_ACCENT, getAccent } from "../Components/accent";
import Equalizer from "../Components/Equalizer";
import "./PlayingQueue.css";

const reorder = (list, startIndex, endIndex) => {
  const result = Array.from(list);
  const [removed] = result.splice(startIndex, 1);
  result.splice(endIndex, 0, removed);

  return result;
};

const container = {
  hidden: {
    opacity: 0,
    transition: {
      when: "afterChildren"
    }
  },
  visible: {
    opacity: 1,
    transition: {
      when: "beforeChildren"
    }
  }
};

const inner = {
  hidden: {
    y: 500
  },
  visible: {
    y: 0
  }
};

const Playing = (ctx, song) => {
  const curSong = ctx.Queue.CurrentSong;
  return !!curSong && curSong.queueId === song.queueId;
};

const QueueRow = ({ ctx, song, index, playing, isPlaying, provided, snapshot }) => {
  const adder = song.addedBy && (ctx.users || []).find(u => u.id === song.addedBy);
  return (
    <div
      className={`pq-row ${isPlaying ? "pq-current" : ""} ${snapshot.isDragging ? "pq-dragging" : ""}`}
      ref={provided.innerRef}
      {...provided.draggableProps}
      {...provided.dragHandleProps}
      onClick={e => {
        e.stopPropagation();
        ctx.openContextMenu(song, "queue");
      }}
    >
      <div className="pq-art" style={song.Image ? { backgroundImage: `url("${song.Image}")` } : null}>
        {!song.Image && <IoMusicalNotes />}
        {isPlaying && (
          <div className="pq-art-eq"><Equalizer active={playing} size={16} /></div>
        )}
      </div>
      <div className="pq-info">
        <div className="pq-name">{song.Name}</div>
        <div className="pq-artist">{song.Artist}</div>
      </div>
      {adder && (
        <img className="pq-adder" src={avatarUrl(adder.id, adder.avatarVersion)} alt={`Added by ${adder.name || adder.user || "a guest"}`} title={`Added by ${adder.name || adder.user || "a guest"}`} />
      )}
      <button
        type="button"
        className="pq-btn"
        aria-label={`Remove ${song.Name}`}
        onClick={e => {
          e.stopPropagation();
          ctx.Queue.RemoveFromQueue(song);
        }}
        onMouseDown={e => e.stopPropagation()}
        onTouchStart={e => e.stopPropagation()}
        onKeyDown={e => e.stopPropagation()}
      >
        <IoClose />
      </button>
      <IoReorderTwo className="pq-handle" aria-hidden="true" />
    </div>
  );
};

const Row = ({ song, index, playing }) => (
  <AppContext.Consumer>
    {ctx => (
      <Draggable draggableId={song.queueId} index={index}>
        {(provided, snapshot) => (
          <QueueRow
            ctx={ctx}
            song={song}
            index={index}
            playing={playing}
            isPlaying={Playing(ctx, song)}
            provided={provided}
            snapshot={snapshot}
          />
        )}
      </Draggable>
    )}
  </AppContext.Consumer>
);

function App(props) {
  const [accent, setAccent] = useState(DEFAULT_ACCENT);
  const current = props.queue && props.queue.CurrentSong;
  const image = current ? current.Image : "";

  useEffect(() => {
    let live = true;
    getAccent(image).then(a => live && setAccent(a));
    return () => {
      live = false;
    };
  }, [image]);

  function onDragEnd(result) {
    if (!result.destination) {
      return;
    }
    if (result.source.index === result.destination.index) {
      return;
    }

    const newSongs = reorder(
      props.queue.Array,
      result.source.index,
      result.destination.index
    );
    props.reorderQueue(newSongs);
  }

  const style = {
    "--accent": accent.color,
    "--accent-rgb": accent.rgb.join(", "),
    "--on-accent": accent.text
  };

  return (
    <motion.div
      onClick={props.close}
      className="pq-overlay"
      variants={container}
      initial="hidden"
      animate="visible"
      exit="hidden"
    >
      <motion.div
        className="pq-sheet"
        style={style}
        variants={inner}
        onClick={e => e.stopPropagation()}
        initial="hidden"
        animate="visible"
        exit="hidden"
        transition={{
          damping: 20
        }}
      >
        <AppContext.Consumer>
          {ctx => (
            <div className="pq-header" onClick={props.close}>
              <div className="pq-grabber" />
              <div className="pq-title">Up Next</div>
              <div className="pq-header-icons">
                <button
                  type="button"
                  className={`pq-btn ${ctx.repeatState ? "pq-on" : ""}`}
                  aria-label="Repeat"
                  onClick={e => {
                    e.stopPropagation();
                    ctx.socket.emit("repeat");
                  }}
                >
                  <IoRepeat />
                  {ctx.repeatState === "song" && <span className="pq-badge">1</span>}
                </button>
                <button
                  type="button"
                  className="pq-btn"
                  aria-label="Shuffle"
                  onClick={e => {
                    e.stopPropagation();
                    ctx.socket.emit("shuffle");
                  }}
                >
                  <IoShuffle />
                </button>
                <button type="button" className="pq-btn" aria-label="Close queue">
                  <IoChevronDown />
                </button>
              </div>
            </div>
          )}
        </AppContext.Consumer>
        <div className="pq-list">
          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable
              droppableId="droppable"
              mode="list"
              renderClone={(provided, snapshot, rubric) => (
                <AppContext.Consumer>
                  {ctx => (
                    <QueueRow
                      ctx={ctx}
                      song={props.queue.Array[rubric.source.index]}
                      index={rubric.source.index}
                      playing={props.playing}
                      isPlaying={Playing(ctx, props.queue.Array[rubric.source.index])}
                      provided={provided}
                      snapshot={snapshot}
                    />
                  )}
                </AppContext.Consumer>
              )}
            >
              {droppableProvided => (
                <AppContext.Consumer>
                  {ctx => (
                    <div {...droppableProvided.droppableProps} ref={droppableProvided.innerRef}>
                      {ctx.Queue.Array.length === 0 && <div className="pq-empty">The queue is empty</div>}
                      {ctx.Queue.Array.map((song, idx) => (
                        <Row key={song.queueId} song={song} index={idx} playing={props.playing} />
                      ))}
                      {droppableProvided.placeholder}
                    </div>
                  )}
                </AppContext.Consumer>
              )}
            </Droppable>
          </DragDropContext>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default App;
