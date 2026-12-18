import { IoCheckmark, IoChevronDown, IoClose, IoMusicalNotes, IoRepeat, IoSaveOutline, IoShuffle, IoTrash } from "react-icons/io5";
import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Droppable, Draggable, DragDropContext } from "@hello-pangea/dnd";
import { AppContext } from "../AppContext";
import { motion } from "motion/react";
import { UserAvatar } from "../Components/avatar";
import { artistLine } from "../Components/songText";
import { canEditSong } from "../Components/permissions";
import SpeakerPicker from "./SpeakerPicker";
import { AutoPick, isAutoPick } from "../Components/AutoPick";
import DragSheet from "../Components/DragSheet";
import { ScrollLock, overlay } from "../Components/motion";
import { BackClose } from "../Components/backStack";
import Equalizer from "../Components/Equalizer";
import SelectionScope, { ScopeContext } from "../Components/SelectionScope";
import { useLongPress } from "../Components/longPress";
import { useRightClick } from "../Components/useRightClick";
import { clickPick } from "../Components/selection";
import DragHandle, { SENSORS, lockToList } from "../Components/DragHandle";
import "./PlayingQueue.css";

const reorder = (list, startIndex, endIndex) => {
  const result = Array.from(list);
  const [removed] = result.splice(startIndex, 1);
  result.splice(endIndex, 0, removed);

  return result;
};

const Played = (ctx, index) => index < ctx.Queue.CurrentSongIndex;

const Playing = (ctx, song) => {
  const curSong = ctx.Queue.CurrentSong;
  return !!curSong && curSong.queueId === song.queueId;
};

const QueueRow = ({ ctx, song, index, playing, isPlaying, played, provided, snapshot, still }) => {
  const adder = song.addedBy && ctx.userById(song.addedBy);
  const scope = useContext(ScopeContext);
  const open = () => ctx.openContextMenu(song, "queue");
  const editable = canEditSong(ctx.isHost, ctx.userID, song);
  const picking = ctx.selection.active;
  const picked = ctx.selection.has(song.queueId);
  const pick = () => ctx.selection.toggle(song, scope);
  const press = useLongPress(picking ? undefined : pick);
  const rightClick = useRightClick(() => (picking ? pick() : open()));
  return (
    <div
      className={`pq-item ${snapshot.isDragging ? "pq-dragging" : ""}`}
      data-current={isPlaying ? "true" : undefined}
      ref={provided.innerRef}
      {...provided.draggableProps}
      style={lockToList(provided.draggableProps.style, ".pq-list")}
    >
      <motion.div layout={still.current ? false : "position"} layoutDependency={index} transition={{ type: "spring", damping: 28, stiffness: 320 }}>
        <div
          className={`pq-row ${isPlaying ? "pq-current" : ""} ${played ? "pq-played" : ""} ${picked ? "pq-picked" : ""}`}
          {...provided.dragHandleProps}
          {...press.handlers}
          onClick={e => {
            if (press.wasLong()) return;
            const mode = clickPick(e);
            if (mode === "range") return ctx.selection.range(song, scope);
            if (mode === "toggle" || picking) return pick();
            open();
          }}
          onPointerDownCapture={rightClick.onPointerDown}
          onContextMenu={e => {
            rightClick.onContextMenu(e);
            e.preventDefault();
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
            <div className="pq-artist">{artistLine(song)}</div>
          </div>
          {!adder && isAutoPick(song) && <AutoPick />}
          {adder && (
            <UserAvatar profile className="pq-adder" id={adder.id} name={adder.name} version={adder.avatarVersion} size={24} title={`Added by ${adder.name || "a guest"}`} />
          )}
          {picking && (
            <span className={`pq-check ${picked ? "pq-check-on" : ""}`} role="checkbox" aria-checked={picked} aria-label={`Select ${song.Name}`}>
              {picked && <IoCheckmark />}
            </span>
          )}
          {!picking && editable && (
            <button
              type="button"
              className="pq-btn"
              aria-label={`Remove ${song.Name}`}
              onClick={e => {
                e.stopPropagation();
                ctx.Queue.RemoveFromQueue(song);
              }}
            >
              <IoClose />
            </button>
          )}
          {editable && <DragHandle />}
        </div>
      </motion.div>
    </div>
  );
};

const Row = ({ song, index, playing, still }) => (
  <AppContext.Consumer>
    {ctx => (
      <Draggable draggableId={song.queueId} index={index} isDragDisabled={!canEditSong(ctx.isHost, ctx.userID, song)}>
        {(provided, snapshot) => (
          <QueueRow
            ctx={ctx}
            song={song}
            index={index}
            playing={playing}
            isPlaying={Playing(ctx, song)}
            played={Played(ctx, index)}
            provided={provided}
            snapshot={snapshot}
            still={still}
          />
        )}
      </Draggable>
    )}
  </AppContext.Consumer>
);

function App(props) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [fairOpen, setFairOpen] = useState(false);
  // Rows slide to a new spot when the queue changes under them, but not while this person is dragging
  const still = useRef(false);
  const listRef = useRef(null);

  // Puts the playing song near the top, keeping the row before it in view
  const scrollToCurrent = behavior => {
    const list = listRef.current;
    const current = list && list.querySelector("[data-current]");
    if (!current) return;
    const previous = current.previousElementSibling;
    const top = list.scrollTop + (previous || current).getBoundingClientRect().top - list.getBoundingClientRect().top - 4;
    list.scrollTo({ top, behavior });
  };

  useLayoutEffect(() => scrollToCurrent("auto"), []);

  // The desktop panel stays open, so it follows the music and comes back to it when Up next is clicked
  const currentId = props.queue.CurrentSong?.queueId;
  const opened = useRef(false);
  useEffect(() => {
    if (!props.inline) return;
    if (!opened.current) return void (opened.current = true);
    if (!still.current) scrollToCurrent("smooth");
  }, [props.inline, currentId, props.focusTick]);

  function onDragEnd(result) {
    setTimeout(() => (still.current = false), 700);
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

  const { scrim, panel } = overlay();

  const sheet = start => (
          <>
        <AppContext.Consumer>
          {ctx => (
            <div className="pq-header" onPointerDown={start}>
              {!props.inline && <div className="pq-grabber" />}
              <div className="pq-head-text">
                <div className="pq-title">Up Next</div>
                {ctx.settings.fairQueue && (
                  <button type="button" className="pq-fair" aria-expanded={fairOpen} onClick={e => { e.stopPropagation(); setFairOpen(open => !open); }} onPointerDown={e => e.stopPropagation()}>
                    Fair queue
                  </button>
                )}
              </div>
              <div className="pq-header-icons">
                {ctx.isHost && (
                  <>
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
                    <button
                      type="button"
                      className="pq-btn"
                      aria-label="Clear queue"
                      disabled={ctx.Queue.Array.length === 0}
                      onClick={e => {
                        e.stopPropagation();
                        setConfirmClear(true);
                      }}
                    >
                      <IoTrash />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="pq-btn"
                  aria-label="Save queue as playlist"
                  title="Save queue as playlist"
                  disabled={ctx.Queue.Array.length === 0}
                  onClick={e => {
                    e.stopPropagation();
                    ctx.openAddToPlaylist(ctx.Queue.Array, "Save queue as playlist");
                  }}
                >
                  <IoSaveOutline />
                </button>
                {!props.inline && (
                  <button type="button" className="pq-btn" aria-label="Close queue" title="Close queue" onClick={props.close}>
                    <IoChevronDown />
                  </button>
                )}
              </div>
            </div>
          )}
        </AppContext.Consumer>
        <AppContext.Consumer>
          {ctx => (
            <>
              {ctx.isHost && confirmClear && (
                <div className="pq-confirm" role="alertdialog" aria-label="Clear the queue?">
                  <span>Clear the whole queue?</span>
                  <button type="button" className="mb-button" onClick={() => setConfirmClear(false)}>Cancel</button>
                  <button
                    type="button"
                    className="mb-button pq-danger"
                    onClick={() => {
                      ctx.socket.emit("clearQueue");
                      setConfirmClear(false);
                    }}
                  >
                    Clear
                  </button>
                </div>
              )}
              {ctx.settings.fairQueue && fairOpen && <div className="pq-fair-note" role="status">Songs from different people take turns.</div>}
              {ctx.isHost && ctx.speakers.length > 1 && <SpeakerPicker speakers={ctx.speakers} socket={ctx.socket} />}
            </>
          )}
        </AppContext.Consumer>
        <div className="pq-list" ref={listRef}>
          <SelectionScope id="queue" songs={props.queue.Array}>
          <DragDropContext sensors={SENSORS} onDragStart={() => (still.current = true)} onDragEnd={onDragEnd}>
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
                      played={Played(ctx, rubric.source.index)}
                      provided={provided}
                      snapshot={snapshot}
                      still={still}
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
                        <Row key={song.queueId} song={song} index={idx} playing={props.playing} still={still} />
                      ))}
                      {droppableProvided.placeholder}
                    </div>
                  )}
                </AppContext.Consumer>
              )}
            </Droppable>
          </DragDropContext>
          </SelectionScope>
        </div>
          </>
  );

  // Inline is the wide layout's side panel: no scrim, no dragging down to dismiss
  if (props.inline) return <div className="pq-sheet pq-inline">{sheet(() => {})}</div>;

  return (
    <motion.div onClick={props.close} className="pq-overlay" {...scrim}>
      <ScrollLock />
      <BackClose onClose={props.close} />
      <DragSheet
        className="pq-sheet"
        onDismiss={props.close}
        onClick={e => e.stopPropagation()}
        {...panel}
      >
        {sheet}
      </DragSheet>
    </motion.div>
  );
}

export default App;
