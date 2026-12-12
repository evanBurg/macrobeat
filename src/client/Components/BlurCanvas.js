import React, { useEffect, useRef } from "react";
import "./blurCanvas.css";

const SIZE = 96;
const native = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;

// A blurred, tinted copy of a picture. The blur is baked once into a tiny canvas that the page only has to stretch, instead of re-blurring a screen-sized image on every frame.
// `blur` is in canvas pixels (SIZE across); object-fit keeps the same crop as background-size: cover.
const BlurCanvas = ({ image, blur = 3, tint = "saturate(1.5) brightness(0.7)" }) => {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !image) return undefined;
    let live = true;
    const img = new Image();
    img.onload = () => {
      if (!live) return;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.imageSmoothingQuality = "high";
      // Drawn bigger than the canvas so the blur has real picture past the edges instead of fading to clear
      const scale = (SIZE * 1.3) / Math.min(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      if (native) ctx.filter = `blur(${blur}px) ${tint}`;
      ctx.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
    };
    img.src = image;
    return () => {
      live = false;
    };
  }, [image, blur, tint]);

  // Safari can't filter a canvas, so it gets the cheap soft stretch plus a plain colour filter
  return <canvas ref={ref} className="cb" width={SIZE} height={SIZE} style={native ? null : { filter: tint }} />;
};

export default BlurCanvas;
