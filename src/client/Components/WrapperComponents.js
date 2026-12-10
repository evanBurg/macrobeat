import React from 'react';

const TextClass = "mb-text";
const HeaderClass = "mb-header";
const MaskClass = "mb-mask";
const ButtonClass = "mb-button";
const ButtonTextClass = "";
const IgnoreProps = ["className", "children"];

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
    <button className={`${ButtonClass} ${props.className || ""}`} type="button" style={props.style} {...spreadProps}>
      <div className={`${ButtonTextClass} ${props.className || ""}`} style={props.textStyle}>
        {props.children}
      </div>
    </button>
  )
}

export { Text, Header, Mask, Button };
export default Text;
