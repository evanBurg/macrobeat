import React, { Component } from "react";
import { IoDisc } from "react-icons/io5";
import { Masonry, SearchField, Box } from "../Components/ui";
import { Page, Row } from "../Components/Page";
import { AppContext } from "../AppContext";
import { StandaloneItem } from "../Components/ItemGroup";
import Loader from "../Components/Loader";
import Empty from "../Components/Empty";
const TallItem = props => <StandaloneItem {...props} type="album" wide />;

class Albums extends Component {
  constructor(props) {
    super(props);

    this.state = {
      search: ""
    };
  }

  getBody = context => {
    const { search } = this.state;
    const albums = context.Library ? context.Library.Albums : {};
    const names = Object.keys(albums).filter(name => name.toLowerCase().includes(search.toLowerCase()));

    if (names.length === 0) {
      return <Empty icon={IoDisc} title={search ? "No matching albums" : "No albums yet"} hint={search ? "" : "Songs you add to the library show up here"} />;
    }

    return <Masonry comp={TallItem} items={names.map(name => albums[name])} />;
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
                    accessibilityLabel="Search albums"
                    id="searchField"
                    onChange={({ value }) => this.setState({ search: value })}
                    placeholder="Search albums.."
                    value={this.state.search}
                  />
                </Box>
              </Row>
              <Row style={{ justifyContent: "center", alignItems: "center" }}>
                {context.loading ? <Box padding={6}><Loader /></Box> : this.getBody(context)}
              </Row>
            </>
          );

          return embedded ? body : <Page heading="Albums">{body}</Page>;
        }}
      </AppContext.Consumer>
    );
  }
}

export default Albums;
