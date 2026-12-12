import React from 'react';

const TextClass = "mb-text";
const HeaderClass = "mb-header";
const MaskClass = "mb-mask";
const ButtonClass = "mb-button";
const IgnoreProps = ["className", "children", "primary", "textStyle"];

const RemoveProps = props => {
  props = {...props};
  IgnoreProps.forEach(key => {
    if (props.hasOwnProperty(key)) {
      delete props[key];
    }
  });

  return props;
};

const Text = props => {
  const spreadProps = RemoveProps(props);

  return (
    <div className={`${TextClass} ${props.className || ""}`} {...spreadProps}>
      {props.children}
    </div>
  );
};

const Header = props => {
  const spreadProps = RemoveProps(props);

  return (
    <div className={`${HeaderClass} ${props.className || ""}`} {...spreadProps}>
      {props.children}
    </div>
  );
};

const Mask = props => {
  const spreadProps = RemoveProps(props);

  return (
    <div className={`${MaskClass} ${props.className || ""}`} {...spreadProps}>
      {props.children}
    </div>
  );
};

const Button = props => {
  const spreadProps = RemoveProps(props);

  return (
    <button className={`${ButtonClass} ${props.primary ? "mb-button-primary" : ""} ${props.className || ""}`} type="button" {...spreadProps}>
      {props.textStyle ? <span style={props.textStyle}>{props.children}</span> : props.children}
    </button>
  )
}

export { Text, Header, Mask, Button };
export default Text;
