import React, { useLayoutEffect, useRef, useState } from "react";
import { UserAvatar } from "../Components/avatar";
import { hereLayout, hereRows } from "./hereLayout";

const MAX_U = 7;
const MIN_U = 3;

const unitPx = () => Math.min(window.innerWidth / 100, (window.innerHeight * 1.7778) / 100);

// Avatars grow to fill the room they are given and shrink as more people arrive, so everyone stays readable from the couch
export const Here = ({ users }) => {
  const box = useRef(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const empty = users.length === 0;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      setRoom(r => (r.width === width && r.height === height ? r : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [empty]);

  if (empty) return null;
  const u = unitPx();
  const layout = hereLayout({ count: users.length, width: room.width, height: room.height, max: MAX_U * u, min: MIN_U * u });
  const { size, ratio, perRow, more } = layout;
  const items = users.slice(0, layout.shown).map(user => ({ user }));
  if (more > 0) items.push({ more });
  const px = `${Math.round(size)}px`;
  const overlap = `${Math.round(size * (ratio - 1))}px`;

  return (
    <div className="sp-here">
      <div className="sp-next-label">Who's here</div>
      <div className="sp-here-box" ref={box} style={{ "--hs": px }}>
        {hereRows(items, perRow).map((row, r) => (
          <div className="sp-here-row" key={r} style={{ marginTop: r ? Math.round(size * 0.08) : 0 }}>
            {row.map((item, i) => (
              <span key={item.user ? item.user.id : "more"} className="sp-here-item" style={{ marginLeft: i ? overlap : 0 }}>
                {item.user ? (
                  <UserAvatar id={item.user.id} name={item.user.name} version={item.user.avatarVersion} size={px} className="sp-ua sp-here-ua" title={item.user.name} />
                ) : (
                  <span className="sp-here-more">+{item.more}</span>
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
