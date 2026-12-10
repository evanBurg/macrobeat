import { useEffect } from "react";
import { lockScroll } from "./scrollLock";

const EASE = [0.22, 1, 0.36, 1];
const IN = { duration: 0.26, ease: EASE };
const OUT = { duration: 0.2, ease: EASE };

const fade = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: IN }, exit: { opacity: 0, transition: OUT } };
const slide = { hidden: { y: "100%" }, visible: { y: 0, transition: IN }, exit: { y: "100%", transition: OUT } };

const spread = variants => ({ variants, initial: "hidden", animate: "visible", exit: "exit" });
const scrim = spread(fade);
const panel = spread(slide);
const panelReduced = spread(fade);

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// One spec for every overlay: panels slide up from the bottom, scrims fade, reduced motion fades only.
// Full-screen pages and drill-down pages use the same panel.
export const overlay = () => ({ scrim, panel: reduced() ? panelReduced : panel });

// Locks page scroll behind an overlay while it is mounted
export const ScrollLock = () => {
  useEffect(() => lockScroll(), []);
  return null;
};
