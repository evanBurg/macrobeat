import React, { Component } from "react";
import { SegmentedControl } from "../Components/ui";
import { Page } from "../Components/Page";
import Artists from "../Artists/Artists";
import Albums from "../Albums/Albums";
import Songs from "../Songs/Songs";
import PlaylistsTab from "../Playlists/PlaylistsTab";

const SECTIONS = ["Artists", "Albums", "Songs", "Playlists"];

// Artists, Albums, Songs and Playlists behind one segmented control
class LibraryScreen extends Component {
  state = { section: 0 };

  renderSection = () => {
    switch (this.state.section) {
      case 0:
        return <Artists embedded />;
      case 1:
        return <Albums embedded />;
      case 2:
        return <Songs embedded />;
      default:
        return <PlaylistsTab />;
    }
  };

  render() {
    return (
      <Page heading="Library">
        <SegmentedControl
          items={SECTIONS}
          selectedItemIndex={this.state.section}
          onChange={({ activeIndex }) => this.setState({ section: activeIndex })}
        />
        {this.renderSection()}
      </Page>
    );
  }
}

export default LibraryScreen;
