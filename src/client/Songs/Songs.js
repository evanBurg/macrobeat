import React, { Component } from "react";
import { IoMusicalNote } from "react-icons/io5";
import { SearchField, Box } from "../Components/ui";
import { Page, Row } from "../Components/Page";
import { AppContext } from "../AppContext";
import SongRow from "../Components/SongRow";
import Loader from "../Components/Loader";
import Empty from "../Components/Empty";

class Songs extends Component {
  constructor(props) {
    super(props);

    this.state = {
      search: ""
    };
  }

  getBody = context => {
    const search = this.state.search.toLowerCase();
    const songs = (context.Library ? context.Library.Songs : []).filter(song => song.Name.toLowerCase().includes(search));

    if (songs.length === 0) {
      return <Empty icon={IoMusicalNote} title={search ? "No matching songs" : "No songs yet"} hint={search ? "" : "Add songs from Search to build the library"} />;
    }

    return (
      <div className="list">
        {songs.map((song, index) => <SongRow key={`${song.ID}-${index}`} song={song} type="song" />)}
      </div>
    );
  }

  render() {
    const { embedded } = this.props;

    return (
      <AppContext.Consumer>
        {context => {
          const body = (
            <>
              <Row>
                <Box
                  alignItems="center"
                  justifyContent="center"
                  display="flex"
                  flex="grow"
                  paddingY={3}
                  paddingX={5}
                >
                  <SearchField
                    accessibilityLabel="Search songs"
                    id="searchField"
                    onChange={({ value }) => this.setState({ search: value })}
                    placeholder="Search songs.."
                    value={this.state.search}
                  />
                </Box>
              </Row>
              {context.loading ? <Box padding={6} display="flex" justifyContent="center"><Loader /></Box> : this.getBody(context)}
            </>
          );

          return embedded ? body : <Page heading="Songs">{body}</Page>;
        }}
      </AppContext.Consumer>
    );
  }
}

export default Songs;
