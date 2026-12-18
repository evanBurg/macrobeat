import { playPauseEvent } from "../playControl";

class Queue {
  constructor(SongArray, CurrentlyPlayingIndex, Socket) {
    this._Queue = SongArray;
    this._ActiveIndex = CurrentlyPlayingIndex;
    this._Socket = Socket;
  }

  JSONCopy = (object) => JSON.parse(JSON.stringify(object));

  get LastSong() {
    if (this._Queue[this._ActiveIndex - 1])
      return this._Queue[this._ActiveIndex - 1];
    else return null;
  }

  get CurrentSong() {
    if (this._Queue[this._ActiveIndex]) return this._Queue[this._ActiveIndex];
    else return null;
  }

  get CurrentSongIndex(){
    return this._ActiveIndex;
  }

  get NextSong() {
    if (this._Queue[this._ActiveIndex + 1])
      return this._Queue[this._ActiveIndex + 1];
    else return null;
  }

  get Array() {
    return this._Queue;
  }

  get Empty() {
    return this._Queue.length === 0;
  }

  SkipTrack() {
    if (this._ActiveIndex + 1 <= this._Queue.length && !!this.NextSong) {
      this._Socket.emit("nextTrack", this.JSONCopy(this.NextSong));
    }
  }

  LastTrack() {
    if (this._ActiveIndex - 1 >= 0 && !!this.LastSong) {
      this._Socket.emit("prevTrack", this.JSONCopy(this.LastSong));
    }
  }

  set SetTrack(index) {
    if (index >= 0 && index <= this._Queue.length) {
      this._ActiveIndex = index;
    }
  }

  PlayPause(playing){
    this._Socket.emit(playPauseEvent(playing));
  }

  Seek(seconds){
    this._Socket.emit("scrub", { positionMs: Math.round(seconds * 1000) });
  }

  AddToQueue(Song){
    this._Socket.emit("queue", this.JSONCopy(Song));
  }

  RemoveFromQueue(Song){
    this._Socket.emit("removeFromQueue", this.JSONCopy(Song));
  }

  RemoveSongsFromQueue(SongArray){
    this._Socket.emit("removeFromQueueMultiple", SongArray.map(Song => ({ queueId: Song.queueId })));
  }

  AddSongsToQueue(SongArray){
    this._Socket.emit("queueMultiple", SongArray.map(Song => this.JSONCopy(Song)));
  }

  PlayNext(Song){
    this._Socket.emit("playNext", this.JSONCopy(Song));
  }

  PlaySongsNext(SongArray){
    this._Socket.emit("playNextMultiple", SongArray.map(Song => this.JSONCopy(Song)));
  }

  AddToLibrary(Song){
    this._Socket.emit("addToLibrary", this.JSONCopy(Song));
  }
  AddSongsToLibrary(SongArray){
    this._Socket.emit("addToLibraryMultiple", SongArray.map(Song => this.JSONCopy(Song)));
  }
  RemoveFromLibrary(Song){
    this._Socket.emit("removeFromLibrary", this.JSONCopy(Song));
  }
  RemoveArtistFromLibrary(SongArray){
    this._Socket.emit("removeArtistFromLibrary", SongArray.map(Song => this.JSONCopy(Song)));
  }
  RemoveAlbumFromLibrary(SongArray){
    this._Socket.emit("removeAlbumFromLibrary", SongArray.map(Song => this.JSONCopy(Song)));
  }
}

export default Queue;
