import React from "react";
import SkeletonRows from "../Components/SkeletonRows";

const ALBUMS = 6;
const ALBUM_WIDTHS = [80, 64, 72, 56, 76, 60];

// Same shapes as the real results: album cards, the count and sort bar, then song rows
const SearchSkeleton = ({ albums }) => (
  <div className="sx-skeleton" aria-hidden="true">
    {albums && (
      <section className="sx-albums">
        <div className="sx-albums-head"><span className="skeleton sx-sk-pill" style={{ width: 56 }} /></div>
        <div className="sx-albums-row">
          {Array.from({ length: ALBUMS }, (_, i) => (
            <div className="sx-album" key={i} style={{ "--sk-delay": `${i * 70}ms` }}>
              <div className="sx-album-art skeleton" />
              <div className="sx-album-name"><span className="skeleton sx-sk-line" style={{ width: `${ALBUM_WIDTHS[i]}%` }} /></div>
              <div className="sx-album-sub"><span className="skeleton sx-sk-line sx-sk-sub" style={{ width: `${ALBUM_WIDTHS[ALBUMS - 1 - i] - 20}%` }} /></div>
            </div>
          ))}
        </div>
      </section>
    )}
    <div className="sx-tools">
      <span className="skeleton sx-sk-pill" style={{ width: 72 }} />
      <span className="skeleton sx-sk-pill" style={{ width: 96 }} />
    </div>
    <div className="list">
      <SkeletonRows count={8} />
    </div>
  </div>
);

export default SearchSkeleton;
