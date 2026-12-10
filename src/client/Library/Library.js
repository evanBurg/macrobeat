import React, { Component } from "react";
import { SegmentedControl } from "../Components/ui";
import { Page } from "../Components/Page";
import Artists from "../Artists/Artists";
import Albums from "../Albums/Albums";
import Songs from "../Songs/Songs";

const SECTIONS = ["Artists", "Albums", "Songs"];

// Artists, Albums and Songs behind one segmented control
class LibraryScreen extends Component {
  state = { section: 0 };

  renderSection = () => {
    switch (this.state.section) {
      case 0:
        return <Artists embedded />;
      case 1:
        return <Albums embedded />;
      default:
        return <Songs embedded />;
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
