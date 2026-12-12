import React from "react";
import { STICKERS } from "./reactionTools";

export const stickerSrc = id => `/img/stickers/${id}.webp`;

STICKERS.forEach(id => { new Image().src = stickerSrc(id); });

const Sticker = ({ id, size = "1em", className = "" }) => (
  <img className={`sticker ${className}`} src={stickerSrc(id)} alt="" width={size} height={size} style={{ width: size, height: size }} draggable={false} />
);

export default Sticker;
