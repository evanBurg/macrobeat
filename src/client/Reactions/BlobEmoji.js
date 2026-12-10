import React, { useState } from "react";
import { EMOJI } from "./reactionTools";

const srcOf = emoji => `/img/emoji/${[...emoji].map(c => c.codePointAt(0)).filter(c => c !== 0xfe0f).map(c => c.toString(16)).join("-")}.svg`;

EMOJI.forEach(emoji => { new Image().src = srcOf(emoji); });

// Blobmoji art for the reaction emoji; the plain emoji if the image is missing
const BlobEmoji = ({ emoji, size = "1em", className = "" }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={className} style={{ fontSize: size, lineHeight: 1 }}>{emoji}</span>;
  return <img className={className} src={srcOf(emoji)} alt={emoji} width={size} height={size} style={{ width: size, height: size }} draggable={false} onError={() => setFailed(true)} />;
};

export default BlobEmoji;
