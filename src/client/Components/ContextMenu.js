import React, { useLayoutEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Text } from "./WrapperComponents";
import { Art } from "./SongRow";
import { artistLine } from "./songText";
import { ScrollLock, overlay } from "./motion";
import { BackClose } from "./backStack";
import { placeMenu, takePoint } from "./menuPoint";
import "./overlays.css";
import "./contextmenu.css";

const ContextItem = props => {
  const Icon = props.icon;
  return (
    <button type="button" className="cm-item" onClick={() => props.onClick(props.selected)}>
      <span className="cm-icon"><Icon /></span>
      <Text className="cm-text">{props.title}</Text>
    </button>
  );
};

const Preview = props => (
  <div className="cm-preview">
    <Art image={props.item.Image} className="cm-art" />
    <div className="cm-preview-text">
      <div className="cm-title">{props.item.Name}</div>
      {props.type !== "artist" && <div className="cm-subtitle">{artistLine(props.item)}</div>}
    </div>
  </div>
);

const POP = { initial: { opacity: 0, scale: 0.96 }, animate: { opacity: 1, scale: 1, transition: { duration: 0.12 } }, exit: { opacity: 0, transition: { duration: 0.1 } } };
const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };

// A right-click opens it as a small menu at the pointer, anything else as the bottom sheet
const Menu = ({ items, close, selected, type }) => {
  const [point] = useState(takePoint);
  const [spot, setSpot] = useState(null);
  const sheet = useRef(null);
  useLayoutEffect(() => {
    if (!point || !sheet.current) return;
    const box = sheet.current.getBoundingClientRect();
    setSpot(placeMenu({ ...point, width: box.width, height: box.height, viewW: window.innerWidth, viewH: window.innerHeight }));
  }, [point]);
  const { scrim, panel } = overlay();
  const onRightClick = e => {
    e.preventDefault();
    close();
  };
  return (
    <motion.div onClick={close} onContextMenu={point ? onRightClick : undefined} key="container" className={`cm-scrim ${point ? "cm-at" : ""}`} {...(point ? FADE : scrim)}>
      <ScrollLock />
      <BackClose onClose={close} />
      <motion.div
        key="menu"
        ref={sheet}
        onClick={e => e.stopPropagation()}
        onContextMenu={e => point && e.stopPropagation()}
        className="cm-sheet"
        style={point ? { left: spot ? spot.left : point.x, top: spot ? spot.top : point.y, visibility: spot ? "visible" : "hidden", transformOrigin: "top left" } : undefined}
        {...(point ? POP : panel)}
      >
        {selected && <Preview item={selected} type={type} />}
        {items.map(item => (
          <ContextItem selected={selected} key={item.key} title={item.title} icon={item.icon} onClick={item.onClick} />
        ))}
      </motion.div>
    </motion.div>
  );
};

const ContextMenu = ({ open, ...props }) => (
  <AnimatePresence>{open && <Menu {...props} />}</AnimatePresence>
);

export default ContextMenu;
