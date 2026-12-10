import React, { Component } from "react";
import QRCodeStyling from "qr-code-styling";
import { DEFAULT_VARIANT, VARIANTS, parseRgb, qrOptions } from "./partyQrStyle";
import "./partyqr.css";

const readAccent = () => parseRgb(getComputedStyle(document.documentElement).getPropertyValue("--accent-rgb"));

// ?qr=glass lets a screen try another style without a rebuild
const queryVariant = () => {
  const value = new URLSearchParams(window.location.search).get("qr");
  return VARIANTS.includes(value) ? value : null;
};

// The join QR, drawn in the browser so it can follow the artwork's accent. Size it with CSS width.
class PartyQR extends Component {
  static defaultProps = { variant: DEFAULT_VARIANT, resolution: 720 };

  state = { accent: readAccent() };
  host = React.createRef();
  signature = "";

  options() {
    const { url, variant, resolution } = this.props;
    return qrOptions(queryVariant() || variant, { data: url, size: resolution, accent: this.state.accent });
  }

  draw() {
    const options = this.options();
    const signature = JSON.stringify(options);
    if (signature === this.signature) return;
    this.signature = signature;
    if (this.qr) return this.qr.update(options);
    this.qr = new QRCodeStyling(options);
    this.qr.append(this.host.current);
  }

  watchAccent = () => {
    const accent = readAccent();
    if (accent.join() !== this.state.accent.join()) this.setState({ accent });
  };

  componentDidMount() {
    this.draw();
    this.observer = new MutationObserver(this.watchAccent);
    this.observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  }

  componentDidUpdate() {
    this.draw();
  }

  componentWillUnmount() {
    this.observer.disconnect();
  }

  render() {
    const variant = queryVariant() || this.props.variant;
    return (
      <div className={`qr qr-${variant}`} role="img" aria-label="QR code to join the party">
        {variant === "record" && <i className="qr-disc" />}
        <div className="qr-sleeve">
          <div className="qr-code" ref={this.host} />
          {variant === "record" && <i className="qr-label" />}
        </div>
      </div>
    );
  }
}

export default PartyQR;
