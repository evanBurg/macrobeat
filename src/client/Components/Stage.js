import { IoMusicalNotes } from "react-icons/io5";
import React from "react";
import { AnimatePresence, motion } from "motion/react";
import BlurCanvas from "./BlurCanvas";
import "./stage.css";

// The new picture fades in over the old one, which stays solid until it is covered (the 0.999 only keeps it mounted that long). Fading both would dip to the dark base halfway.
export const Backdrop = React.memo(({ image }) => (
  <div className="st-bg">
    <AnimatePresence initial={false}>
      {image && (
        <motion.div
          key={image}
          className="st-bg-img"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0.999 }}
          transition={{ duration: 0.9 }}
        >
          <BlurCanvas image={image} />
        </motion.div>
      )}
    </AnimatePresence>
  </div>
));

const Cover = ({ image }) => {
  const [failed, setFailed] = React.useState(null);
  React.useEffect(() => {
    if (!image) return;
    const img = new Image();
    img.onerror = () => setFailed(image);
    img.src = image;
  }, [image]);

  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={image || "none"}
        className="st-cover"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0.999 }}
        transition={{ duration: 0.5 }}
      >
        {image && failed !== image ? (
          <div className="st-cover-img" style={{ backgroundImage: `url("${image}")` }} />
        ) : (
          <div className="st-cover-empty"><IoMusicalNotes /></div>
        )}
      </motion.div>
    </AnimatePresence>
  );
};

// Rounded cover with a vinyl record peeking out from behind it
export const Stage = React.memo(({ image, spinning }) => (
  <div className={`st-stage ${spinning ? "st-spinning" : ""}`}>
    <div className="st-vinyl">
      <div className="st-vinyl-disc">
        <div className="st-vinyl-label">
          <AnimatePresence initial={false}>
            {image && (
              <motion.div key={image} className="st-vinyl-label-img" style={{ backgroundImage: `url("${image}")` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0.999 }} transition={{ duration: 0.5 }} />
            )}
          </AnimatePresence>
          <div className="st-vinyl-hole" />
        </div>
      </div>
    </div>
    <Cover image={image} />
  </div>
));
