import React from "react";
import { motion, useDragControls } from "motion/react";

const DISTANCE = 120;
const VELOCITY = 600;

// A sheet that drags down to dismiss. Only the zones that call `start` begin a drag, so inner lists and sliders keep scrolling.
// `start` also takes a pointerdown that already moved, for a swipe handed over once it's clearly heading down.
const DragSheet = ({ onDismiss, children, ...props }) => {
  const controls = useDragControls();

  return (
    <motion.div
      {...props}
      drag="y"
      dragControls={controls}
      dragListener={false}
      dragDirectionLock
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.7 }}
      dragMomentum={false}
      dragSnapToOrigin
      onDragEnd={(e, info) => {
        if (info.offset.y > DISTANCE || info.velocity.y > VELOCITY) {
          navigator.vibrate?.(10);
          onDismiss();
        }
      }}
    >
      {children(e => controls.start(e))}
    </motion.div>
  );
};

export default DragSheet;
