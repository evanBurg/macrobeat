import React, { Component } from "react";
import { Masonry, SearchField, Box } from "../Components/ui";
import { Page, Row } from "../Components/Page";
import { AppContext } from "../AppContext";
import { StandaloneItem } from "../Components/ItemGroup";
import Loader from "../Components/Loader";
import Empty from "../Components/Empty";
const TallItem = props => <StandaloneItem {...props} type="album" wide />;

const styles = {
  loaderContainer: {
    width: "100%",
    margin: 25,
    height: "10em",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    verticalAlign: "middle",
    justifyContent: "center",
    alignItems: "center"
  },
  search: { width: "100%" },
  row: { justifyContent: "center", alignItems: "center" }
};

class Albums extends Component {
  constructor(props) {
    super(props);

    this.state = {
      search: ""
    };
  }

  getBody = context => {
    let {search} = this.state;
    if(context.Library.Albums && Object.keys(context.Library.Albums).length > 0){
      if(search){
        return <Masonry
        flexible
        comp={TallItem}
        items={Object.keys(context.Library.Albums).filter(name => name.toLowerCase().includes(search.toLowerCase())).map(
          albumName => {
            return context.Library.Albums[albumName];
          }
        )}
        minCols={1}
      />
      }

      return <Masonry
              flexible
              comp={TallItem}
              items={Object.keys(context.Library.Albums).map(
                albumName => {
                  return context.Library.Albums[albumName];
                }
              )}
              minCols={1}
            />
    }else{
      return <Empty/>
    }
  }

  render() {
    return (
      <AppContext.Consumer>
        {context => (
          <Page heading="Albums">
            <Row>
              <Box
                alignItems="center"
                justifyContent="center"
                display="flex"
                flex="grow"
                paddingY={5}
              >
                <SearchField
                  accessibilityLabel="Search albums"
                  id="searchField"
                  onChange={({ value }) => this.setState({ search: value })}
                  placeholder="Search albums.."
                  value={this.state.search}
                  style={styles.search}
                />
              </Box>
            </Row>
            <Row style={styles.row}>
              {context.loading ? (
                <div style={styles.loaderContainer}>
                  <Loader type="ball-scale" color="black" />
                </div>
              ) : (
                this.getBody(context)
              )}
            </Row>
          </Page>
        )}
      </AppContext.Consumer>
    );
  }
}

export default Albums;
