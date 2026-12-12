import React from "react";
import { Droppable, Draggable, DragDropContext } from "@hello-pangea/dnd";
import { AppContext } from "../AppContext";
import SongRow from "../Components/SongRow";
import SelectionScope from "../Components/SelectionScope";
import { positionsOf, songKey } from "../Components/selection";
import DragHandle, { SENSORS, lockToList } from "../Components/DragHandle";
import { addAction, removeAction } from "../Components/songActions";
import { formatLength } from "../Library/libraryTools";
import { toTrack } from "./playlistTools";

const keyOf = songKey;

const Row = ({ ctx, track, index, editable, onRemove, provided, snapshot }) => (
  <div ref={provided.innerRef} {...provided.draggableProps} style={lockToList(provided.draggableProps.style, ".pl-scroll")} className={snapshot.isDragging ? "pl-dragging" : ""}>
    <SongRow
      song={track}
      quickAdd={false}
      subtitle={[track.Artist, formatLength(track.Length)].filter(Boolean).join(" · ")}
      actions={{ right: snapshot.isDragging ? undefined : addAction(ctx, toTrack(track)), left: editable && !snapshot.isDragging ? { ...removeAction(ctx, track), onTrigger: () => onRemove(index) } : undefined }}
      trailing={editable && <DragHandle dragHandleProps={provided.dragHandleProps} />}
    />
  </div>
);

// A playlist's songs. Editors drag the handle to reorder and swipe left to remove; everyone swipes right to queue.
// Long-press picks songs; editors can then remove all the picked ones at once.
const TrackList = ({ tracks, editable, onMove, onRemove, onRemoveMany }) => (
  <SelectionScope id="playlist" songs={tracks} onRemove={editable && onRemoveMany ? songs => onRemoveMany(positionsOf(songs, tracks)) : undefined}>
  <AppContext.Consumer>
    {ctx => (
      <DragDropContext sensors={SENSORS} enableDefaultSensors={false} onDragEnd={({ source, destination }) => destination && destination.index !== source.index && onMove(source.index, destination.index)}>
        <Droppable
          droppableId="playlist"
          mode="list"
          renderClone={(provided, snapshot, rubric) => (
            <Row ctx={ctx} track={tracks[rubric.source.index]} index={rubric.source.index} editable={editable} onRemove={onRemove} provided={provided} snapshot={snapshot} />
          )}
        >
          {droppable => (
            <div {...droppable.droppableProps} ref={droppable.innerRef}>
              {tracks.map((track, index) => (
                <Draggable key={keyOf(track)} draggableId={keyOf(track)} index={index} isDragDisabled={!editable}>
                  {(provided, snapshot) => <Row ctx={ctx} track={track} index={index} editable={editable} onRemove={onRemove} provided={provided} snapshot={snapshot} />}
                </Draggable>
              ))}
              {droppable.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    )}
  </AppContext.Consumer>
  </SelectionScope>
);

export default TrackList;
