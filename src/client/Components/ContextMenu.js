import React, { Component } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Text } from "./WrapperComponents";
import { Art } from "./SongRow";
import { artistLine } from "./songText";
import "./overlays.css";

const ItemVariants = {
  hidden: { y: 30, opacity: 0, transition: { y: { stiffness: 1000 } } },
  visible: { y: 0, opacity: 1, transition: { y: { stiffness: 1000, velocity: -100 } } }
};

const ContextItem = props => {
  const Icon = props.icon;
  return (
    <motion.button
      type="button"
      variants={ItemVariants}
      initial="hidden"
      animate="visible"
      exit="hidden"
      className="cm-item"
      onClick={() => props.onClick(props.selected)}
    >
      <span className="cm-icon"><Icon /></span>
      <Text className="cm-text">{props.title}</Text>
    </motion.button>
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

class ContextMenu extends Component {
  state = {
    actuallyOpen: false //Toggles after animation in is finished / animation out is finished
  };

  toggleActuallyOpen = actuallyOpen => this.setState({ actuallyOpen });

  menu = {
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        when: "beforeChildren",
        staggerChildren: 0.03,
        delayChildren: 0.05,
        duration: 0.2
      }
    },
    hidden: {
      opacity: 0,
      y: 100,
      transition: {
        when: "afterChildren",
        staggerChildren: 0.05,
        staggerDirection: -1,
        duration: 0.2
      }
    }
  };

  container = {
    visible: {
      opacity: 1
    },
    hidden: {
      opacity: 0
    }
  };

  render() {
    const { items, open, close, selected, type } = this.props;

    return (
      <AnimatePresence>
        {open && (
          <motion.div
            onClick={close}
            key="container"
            className="cm-scrim"
            variants={this.container}
            initial={"hidden"}
            animate={"visible"}
            exit={"hidden"}
          >
            <motion.div
              key="menu"
              onClick={e => e.stopPropagation()}
              className="cm-sheet"
              variants={this.menu}
              initial={"hidden"}
              animate={"visible"}
              exit={"hidden"}
            >
              {selected && <Preview item={selected} type={type} />}
              {items.map(item => (
                <ContextItem
                  selected={selected}
                  key={item.key}
                  title={item.title}
                  icon={item.icon}
                  onClick={item.onClick}
                />
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }
}

export default ContextMenu;
