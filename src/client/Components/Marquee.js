import React, { Component } from "react";
import "./widgets.css";

const GAP = 48;
const SPEED = 40;

class Marquee extends Component {
  state = { distance: 0 };

  box = React.createRef();
  text = React.createRef();
  observer = null;

  measure = () => {
    const box = this.box.current;
    const text = this.text.current;
    if (!box || !text) return;
    const distance = text.scrollWidth > box.clientWidth + 1 ? text.scrollWidth + GAP : 0;
    if (distance !== this.state.distance) this.setState({ distance });
  };

  componentDidMount() {
    this.measure();
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(this.measure);
      this.observer.observe(this.box.current);
    }
  }

  componentDidUpdate(prevProps) {
    if (prevProps.children !== this.props.children) this.measure();
  }

  componentWillUnmount() {
    if (this.observer) this.observer.disconnect();
  }

  render() {
    const { distance } = this.state;
    const { children, className = "" } = this.props;
    return (
      <div ref={this.box} className={`mq ${distance ? "mq-run" : ""} ${className}`} title={children}>
        <div
          className="mq-track"
          style={{ "--mq-dist": `${distance}px`, "--mq-dur": `${Math.max(6, distance / SPEED)}s` }}
          key={children}
        >
          <span ref={this.text} style={{ paddingRight: distance ? GAP : 0 }}>{children}</span>
          {distance > 0 && <span aria-hidden="true" style={{ paddingRight: GAP }}>{children}</span>}
        </div>
      </div>
    );
  }
}

export default Marquee;
