import React, { Component } from "react";
import { IoMusicalNote } from "react-icons/io5";
import { Page } from "../Components/Page";
import { AppContext } from "../AppContext";
import SongRow from "../Components/SongRow";
import SelectionScope from "../Components/SelectionScope";
import SkeletonRows from "../Components/SkeletonRows";
import Empty from "../Components/Empty";
import { artistLine } from "../Components/songText";
import { Tools } from "../Library/Tools";
import { SONG_SORTS, plural, sectionsByLetter, sortSongs } from "../Library/libraryTools";
import "../Library/library.css";

class Songs extends Component {
  state = { search: "", sort: "recent", toolsHeight: 0 };

  tools = React.createRef();

  componentDidMount() {
    this.measure();
  }

  componentDidUpdate() {
    this.measure();
  }

  // The A-Z headers stick just under the search field
  measure() {
    const height = this.tools.current ? this.tools.current.offsetHeight : 0;
    if (height !== this.state.toolsHeight) this.setState({ toolsHeight: height });
  }

  matches = (song, needle) => !needle || song.Name.toLowerCase().includes(needle) || artistLine(song).toLowerCase().includes(needle);

  renderRows = songs => <>{songs.map((song, index) => <SongRow key={`${song.ID}-${index}`} song={song} type="song" />)}</>;

  getBody = songs => {
    const { search, sort } = this.state;

    if (songs.length === 0) {
      return <Empty icon={IoMusicalNote} title={search ? "No matching songs" : "No songs yet"} hint={search ? "Try a different title or artist" : "Add songs from Search to build the library"} />;
    }

    if (sort !== "az") return <div className="lb-list">{this.renderRows(songs)}</div>;

    return (
      <div className="lb-list" style={{ "--lb-tools-h": `${this.state.toolsHeight}px` }}>
        {sectionsByLetter(songs, song => song.Name).map(section => (
          <section key={section.letter}>
            <h3 className="lb-letter">{section.letter}</h3>
            {this.renderRows(section.items)}
          </section>
        ))}
      </div>
    );
  };

  render() {
    const { embedded } = this.props;
    const { search, sort } = this.state;
    const needle = search.trim().toLowerCase();

    return (
      <AppContext.Consumer>
        {context => {
          const waiting = context.loading || !context.Library;
          const all = waiting ? [] : context.Library.Songs;
          const songs = sortSongs(all.filter(song => this.matches(song, needle)), sort);
          const body = (
            <>
              <Tools
                ref={this.tools}
                label="songs"
                search={search}
                onSearch={search => this.setState({ search })}
                options={SONG_SORTS}
                sort={sort}
                onSort={sort => this.setState({ sort })}
                summary={waiting ? "" : plural(all.length, "song")}
              />
              {waiting ? <div className="lb-list"><SkeletonRows count={9} /></div> : <SelectionScope id="library" songs={songs}>{this.getBody(songs)}</SelectionScope>}
            </>
          );

          return embedded ? body : <Page heading="Songs">{body}</Page>;
        }}
      </AppContext.Consumer>
    );
  }
}

export default Songs;
