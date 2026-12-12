import React, { Component } from "react";
import { IoDisc } from "react-icons/io5";
import { Page } from "../Components/Page";
import { AppContext } from "../AppContext";
import Empty from "../Components/Empty";
import { Tools } from "../Library/Tools";
import { AlbumTile, TileSkeletons } from "../Library/Tiles";
import { ALBUM_SORTS, plural, sortAlbums } from "../Library/libraryTools";
import "../Library/library.css";

// Songs with no album end up under "Unknown", which isn't worth a tile
const real = album => album.Name && album.Name.trim().toLowerCase() !== "unknown";

class Albums extends Component {
  state = { search: "", sort: "recent" };

  getBody = (context, albums) => {
    const { search } = this.state;

    if (albums.length === 0) {
      return <Empty icon={IoDisc} title={search ? "No matching albums" : "No albums yet"} hint={search ? "Try a different title or artist" : "Songs with album details show up here"} />;
    }

    return (
      <div className="lb-grid lb-grid-albums">
        {albums.map(album => <AlbumTile key={album.Name} album={album} onOpen={context.openCollection} />)}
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
          const all = waiting ? [] : Object.values(context.Library.Albums).filter(real);
          const albums = sortAlbums(all.filter(album => album.Name.toLowerCase().includes(needle) || String(album.Artist).toLowerCase().includes(needle)), sort);
          const body = (
            <>
              <Tools
                label="albums"
                search={search}
                onSearch={search => this.setState({ search })}
                options={ALBUM_SORTS}
                sort={sort}
                onSort={sort => this.setState({ sort })}
                summary={waiting ? "" : plural(all.length, "album")}
              />
              {waiting ? <div className="lb-grid lb-grid-albums"><TileSkeletons count={8} /></div> : this.getBody(context, albums)}
            </>
          );

          return embedded ? body : <Page heading="Albums">{body}</Page>;
        }}
      </AppContext.Consumer>
    );
  }
}

export default Albums;
