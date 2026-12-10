import React from "react";
import { IoPlay } from "react-icons/io5";
import "./ui.css";

const unit = n => (n === undefined ? undefined : n * 4);
const justify = { between: "space-between", around: "space-around", center: "center", start: "flex-start", end: "flex-end" };

export const Box = ({ display, flex, alignItems, justifyContent, padding, paddingX, paddingY, overflow, shape, style, children, ...rest }) => (
  <div
    {...rest}
    style={{
      display: display === "flex" ? "flex" : undefined,
      flexGrow: flex === "grow" ? 1 : undefined,
      alignItems,
      justifyContent: justify[justifyContent] || justifyContent,
      padding: unit(padding),
      paddingLeft: unit(paddingX),
      paddingRight: unit(paddingX),
      paddingTop: unit(paddingY),
      paddingBottom: unit(paddingY),
      overflowX: overflow === "scrollX" ? "auto" : undefined,
      borderRadius: shape === "rounded" ? 8 : undefined,
      ...style
    }}
  >
    {children}
  </div>
);

const headingSizes = { xs: "1.1rem", sm: "1.6rem", md: "2rem", lg: "2.6rem" };
export const Heading = ({ size = "md", children }) => (
  <h1 className="mb-header" style={{ fontSize: headingSizes[size] }}>
    {children}
  </h1>
);

const avatarSizes = { sm: 24, md: 40, lg: 72 };
export const Avatar = ({ size = "md", name, src }) => {
  const px = avatarSizes[size] || 40;
  return <img className="mb-avatar" alt={name} src={src} width={px} height={px} />;
};

export const Label = ({ htmlFor, children }) => (
  <label className="mb-label" htmlFor={htmlFor}>
    {children}
  </label>
);

const makeInput = type => ({ id, onChange, placeholder, value, style, accessibilityLabel }) => (
  <input
    className="mb-input"
    type={type}
    id={id}
    aria-label={accessibilityLabel}
    placeholder={placeholder}
    value={value ?? ""}
    style={style}
    onChange={event => onChange?.({ value: event.target.value, event })}
  />
);
export const TextField = makeInput("text");
export const SearchField = makeInput("search");

export const SegmentedControl = ({ items, selectedItemIndex, onChange }) => (
  <div className="mb-segmented">
    {items.map((item, activeIndex) => (
      <button
        key={activeIndex}
        type="button"
        className={`mb-segmented-item${activeIndex === selectedItemIndex ? " selected" : ""}`}
        onClick={event => onChange?.({ event, activeIndex })}
      >
        {item}
      </button>
    ))}
  </div>
);

/** `comp` receives `{ data, itemIdx }` like the old gestalt Masonry. */
export const Masonry = ({ comp: Comp, items }) => (
  <div className="mb-masonry">
    {items.map((data, itemIdx) => (
      <Comp key={itemIdx} data={data} itemIdx={itemIdx} />
    ))}
  </div>
);

export const Collage = ({ columns = 2, width, height, renderImage }) => {
  const count = columns * columns;
  const cellW = width / columns;
  const cellH = height / columns;
  return (
    <div className="mb-collage" style={{ width, height, gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>{renderImage({ index, width: cellW, height: cellH })}</div>
      ))}
    </div>
  );
};

export const Mask = ({ width, height, shape, wash, children }) => (
  <div
    className="mb-mask"
    style={{ width, height, borderRadius: shape === "rounded" ? 12 : undefined, position: "relative" }}
  >
    {children}
    {wash && <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.25)", pointerEvents: "none" }} />}
  </div>
);

export const Image = ({ src, color, alt, children }) => (
  <div className="mb-collage-image" role="img" aria-label={alt} style={{ backgroundColor: color, backgroundImage: `url(${src})` }}>
    {children}
  </div>
);

export const IconButton = ({ accessibilityLabel, bgColor = "white", onClick }) => (
  <button type="button" className="mb-icon-button" aria-label={accessibilityLabel} style={{ background: bgColor }} onClick={onClick}>
    <IoPlay size={22} color="#555" />
  </button>
);
