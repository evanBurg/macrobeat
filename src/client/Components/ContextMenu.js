import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Text } from "./WrapperComponents";
import { Art } from "./SongRow";
import { artistLine } from "./songText";
import { ScrollLock, overlay } from "./motion";
import { BackClose } from "./backStack";
import "./overlays.css";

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

const Menu = ({ items, close, selected, type }) => {
  const { scrim, panel } = overlay();
  return (
    <motion.div onClick={close} key="container" className="cm-scrim" {...scrim}>
      <ScrollLock />
      <BackClose onClose={close} />
      <motion.div key="menu" onClick={e => e.stopPropagation()} className="cm-sheet" {...panel}>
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
