import React from "react";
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
      borderRadius: shape === "rounded" ? "var(--radius-s)" : undefined,
      ...style
    }}
  >
    {children}
  </div>
);

const headingSizes = { xs: "var(--fs-xl)", sm: "var(--fs-2xl)", md: "var(--fs-display)", lg: "2.6rem" };
export const Heading = ({ size = "md", className = "", children }) => (
  <h1 className={`mb-header ${className}`} style={{ fontSize: headingSizes[size] }}>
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

const makeInput = type => ({ id, onChange, onKeyDown, invalid, placeholder, value, style, accessibilityLabel }) => (
  <input
    className={`mb-input${invalid ? " mb-input-invalid" : ""}`}
    aria-invalid={invalid || undefined}
    type={type}
    id={id}
    aria-label={accessibilityLabel}
    placeholder={placeholder}
    value={value ?? ""}
    style={style}
    onKeyDown={onKeyDown}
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
