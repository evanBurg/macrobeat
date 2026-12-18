import React, { Component } from "react";
import { IoArrowUndo, IoGrid, IoTrash } from "react-icons/io5";
import { Strokes } from "./DrawingView";
import {
  HEIGHT, MAX_POINTS, MAX_STROKES, PALETTE, SIZES, WIDTH,
  clampPoint, fromDrawing, hitsStroke, pointCount, simplify, smoothPoint, toDrawing, withinLimits
} from "./drawing";
import "./drawingpad.css";

const ERASER_REACH = { 1: 3, 2: 5, 4: 8 };

// A 256x192 pad for statuses and chat. It reports the finished drawing (or null when empty) through onChange.
class DrawingPad extends Component {
  state = {
    strokes: fromDrawing(this.props.value),
    color: 0,
    size: 2,
    erasing: false,
    lined: true,
    full: false
  };

  list = fromDrawing(this.props.value);
  surface = React.createRef();
  active = null;
  smoothed = null;
  erased = false;

  logical = e => {
    const rect = this.surface.current.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * WIDTH, ((e.clientY - rect.top) / rect.height) * HEIGHT];
  };

  // The strokes live here so rapid pointer events never read stale state
  set = (strokes, full = false) => {
    this.list = strokes;
    this.setState({ strokes, full });
  };

  report = () => this.props.onChange?.(toDrawing(this.list));

  onDown = e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    this.surface.current.setPointerCapture?.(e.pointerId);
    const raw = this.logical(e);
    this.erased = false;

    if (this.state.erasing) {
      this.active = { erase: true };
      return this.erase(raw);
    }
    const [x, y] = clampPoint(...raw);
    const next = [...this.list, { c: this.state.color, s: this.state.size, p: [x, y] }];
    if (!withinLimits(next)) {
      this.active = { blocked: true };
      return this.setState({ full: true });
    }
    this.smoothed = raw;
    this.active = { index: next.length - 1 };
    this.set(next);
  };

  erase = raw => {
    const reach = ERASER_REACH[this.state.size];
    const kept = this.list.filter(stroke => !hitsStroke(stroke, raw[0], raw[1], reach));
    if (kept.length === this.list.length) return;
    this.erased = true;
    this.set(kept);
  };

  addPoint = (raw, final) => {
    const { index } = this.active;
    const stroke = this.list[index];
    if (!stroke) return;
    this.smoothed = final ? raw : smoothPoint(this.smoothed, raw);
    const [x, y] = clampPoint(...this.smoothed);
    const p = stroke.p;
    if (p[p.length - 2] === x && p[p.length - 1] === y) return;
    const next = this.list.map((s, i) => (i === index ? { ...stroke, p: [...p, x, y] } : s));
    if (!withinLimits(next)) {
      this.active = { blocked: true };
      return this.setState({ full: true });
    }
    this.set(next);
  };

  onMove = e => {
    if (!this.active || this.active.blocked) return;
    const events = e.nativeEvent.getCoalescedEvents?.() || [];
    (events.length ? events : [e.nativeEvent]).forEach(ev => {
      if (!this.active || this.active.blocked) return;
      const raw = this.logical(ev);
      if (this.active.erase) this.erase(raw);
      else this.addPoint(raw, false);
    });
  };

  onUp = e => {
    const active = this.active;
    this.active = null;
    if (!active) return;
    if (active.erase) return this.erased && this.report();
    if (!active.blocked) {
      this.active = active;
      if (e.type === "pointerup") this.addPoint(this.logical(e), true);
      this.active = null;
      const stroke = this.list[active.index];
      if (stroke) this.set(this.list.map((s, i) => (i === active.index ? { ...s, p: simplify(s.p) } : s)), this.state.full);
    }
    this.report();
  };

  undo = () => {
    this.set(this.list.slice(0, -1));
    this.report();
  };

  clear = () => {
    this.set([]);
    this.report();
  };

  render() {
    const { strokes, color, size, erasing, lined, full } = this.state;
    const points = pointCount(strokes);
    const level = full || points >= MAX_POINTS ? "dp-full" : points > MAX_POINTS * 0.85 ? "dp-near" : "";

    return (
      <div className="dp">
        <div
          ref={this.surface}
          className={`dp-surface ${lined ? "dp-lined" : ""} ${erasing ? "dp-erasing" : ""}`}
          role="img"
          aria-label="Drawing area"
          onPointerDown={this.onDown}
          onPointerMove={this.onMove}
          onPointerUp={this.onUp}
          onPointerCancel={this.onUp}
          onContextMenu={e => e.preventDefault()}
        >
          <svg className="dv" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} shapeRendering="crispEdges">
            <Strokes strokes={strokes} />
          </svg>
        </div>

        <div className="dp-palette" role="radiogroup" aria-label="Colour">
          {PALETTE.map((hex, i) => (
            <button
              key={hex}
              type="button"
              role="radio"
              aria-checked={!erasing && color === i}
              aria-label={`Colour ${i + 1}`}
              className={`dp-swatch ${!erasing && color === i ? "dp-on" : ""}`}
              style={{ background: hex }}
              onClick={() => this.setState({ color: i, erasing: false })}
            />
          ))}
        </div>

        <div className="dp-bar">
          <div className="dp-sizes" role="radiogroup" aria-label="Brush size">
            {SIZES.map(s => (
              <button key={s} type="button" role="radio" aria-checked={size === s} aria-label={`Brush ${s}`} className={`dp-size ${size === s ? "dp-on" : ""}`} onClick={() => this.setState({ size: s })}>
                <i style={{ width: 3 + s * 3, height: 3 + s * 3 }} />
              </button>
            ))}
          </div>
          <button type="button" className={`dp-tool dp-eraser ${erasing ? "dp-on" : ""}`} aria-pressed={erasing} onClick={() => this.setState({ erasing: !erasing })}>
            Eraser
          </button>
          <div className="dp-actions">
            <button type="button" className={`dp-icon ${lined ? "dp-on" : ""}`} aria-label="Lined paper" title="Lined paper" aria-pressed={lined} onClick={() => this.setState({ lined: !lined })}>
              <IoGrid />
            </button>
            <button type="button" className="dp-icon" aria-label="Undo" title="Undo" disabled={strokes.length === 0} onClick={this.undo}>
              <IoArrowUndo />
            </button>
            <button type="button" className="dp-icon" aria-label="Clear drawing" title="Clear drawing" disabled={strokes.length === 0} onClick={this.clear}>
              <IoTrash />
            </button>
          </div>
          <span className={`dp-count ${level}`} role="status" title={`${strokes.length} of ${MAX_STROKES} strokes`}>
            {points} / {MAX_POINTS}
          </span>
        </div>
        {full && <div className="dp-limit" role="alert">That's all the ink this drawing holds. Undo or erase to keep going.</div>}
      </div>
    );
  }
}

export default DrawingPad;
