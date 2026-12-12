import { IoPlaySkipForward, IoTime } from "react-icons/io5";
import React, { Component, useEffect, useRef } from "react";
import { AppContext } from "../AppContext";
import { Page } from "../Components/Page";
import Empty from "../Components/Empty";
import SongRow from "../Components/SongRow";
import SelectionScope from "../Components/SelectionScope";
import SkeletonRows from "../Components/SkeletonRows";
import { UserAvatar } from "../Components/avatar";
import { AutoPick, isAutoPick } from "../Components/AutoPick";
import { groupNights } from "./groupNights";
import { formatTime } from "../Components/time";
import "./History.css";

const PAGE = 50;

// Fires once when scrolled near, so the next page loads without a button
const Sentinel = ({ onVisible }) => {
  const el = useRef(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => entries[0].isIntersecting && onVisible(), { rootMargin: "600px" });
    observer.observe(el.current);
    return () => observer.disconnect();
  }, [onVisible]);
  return <div ref={el} className="hs-sentinel" />;
};

const Meta = ({ item }) => (
  <div className="hs-meta">
    {item.skipped && <IoPlaySkipForward className="hs-skip" title="Skipped" aria-label="Skipped" />}
    {!item.addedBy && isAutoPick(item.track) && <AutoPick />}
    {item.addedBy && (
      <UserAvatar profile className="hs-adder" id={item.addedBy.id} name={item.addedBy.name} version={item.addedBy.avatarVersion} size={24} title={`Added by ${item.addedBy.name}`} />
    )}
    <span className="hs-time">{formatTime(item.startedAt)}</span>
  </div>
);

class History extends Component {
  static contextType = AppContext;

  state = { items: [], nextBefore: null, status: "loading", loadingMore: false };

  unmounted = false;

  fetchPage = async before => {
    const response = await fetch(`/api/history?limit=${PAGE}${before ? `&before=${before}` : ""}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`History ${response.status}`);
    return response.json();
  };

  load = async () => {
    try {
      const page = await this.fetchPage();
      if (this.unmounted) return;
      if (!page) return this.setState({ status: "unavailable" });
      this.setState({ items: page.items, nextBefore: page.nextBefore ?? null, status: "ready" });
    } catch {
      if (!this.unmounted) this.setState({ status: "error" });
    }
  };

  // New plays go on top; everything already loaded stays, with fresh data for plays that changed
  refresh = async () => {
    try {
      const page = await this.fetchPage();
      if (this.unmounted || !page) return;
      this.setState(state => {
        const byId = new Map(state.items.map(item => [item.id, item]));
        page.items.forEach(item => byId.set(item.id, item));
        const items = [...byId.values()].sort((a, b) => b.startedAt - a.startedAt);
        return { items, nextBefore: state.items.length ? state.nextBefore : page.nextBefore ?? null, status: "ready" };
      });
    } catch {
      // keep what is on screen
    }
  };

  loadMore = async () => {
    const { nextBefore, loadingMore, status } = this.state;
    if (nextBefore == null || loadingMore || status !== "ready") return;
    this.setState({ loadingMore: true });
    try {
      const page = await this.fetchPage(nextBefore);
      if (this.unmounted) return;
      this.setState(state => {
        const seen = new Set(state.items.map(item => item.id));
        const older = page ? page.items.filter(item => !seen.has(item.id)) : [];
        return { items: [...state.items, ...older], nextBefore: page ? page.nextBefore ?? null : null, loadingMore: false };
      });
    } catch {
      if (!this.unmounted) this.setState({ loadingMore: false });
    }
  };

  changed = () => {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(this.refresh, 300);
  };

  componentDidMount() {
    this.load();
    this.context.socket.on("history:changed", this.changed);
  }

  componentWillUnmount() {
    this.unmounted = true;
    clearTimeout(this.refreshTimer);
    this.context.socket.off("history:changed", this.changed);
  }

  renderBody() {
    const { items, nextBefore, status, loadingMore } = this.state;

    if (status === "loading") return <div className="list"><SkeletonRows count={8} /></div>;
    if (status === "unavailable") return <Empty icon={IoTime} title="History isn't available yet" hint="The server doesn't have a play history to show" />;
    if (status === "error") {
      return (
        <Empty icon={IoTime} title="Couldn't load history" hint="Check your connection and try again">
          <button type="button" className="mb-button" onClick={this.load}>Retry</button>
        </Empty>
      );
    }
    if (items.length === 0) return <Empty icon={IoTime} title="No plays yet" hint="Songs show up here once they've played" />;

    return (
      <SelectionScope id="history" songs={items.map(item => item.track)}>
      <div className="list">
        {groupNights(items).map(group => (
          <section className="hs-group" key={group.key}>
            <div className="hs-head">
              <h2 className="hs-title">{group.title}<span> · {group.items.length} {group.items.length === 1 ? "song" : "songs"}</span></h2>
              <span className="hs-date">{group.date}</span>
            </div>
            {group.items.map(item => (
              <SongRow key={item.id} song={item.track} trailing={<Meta item={item} />} quickAdd={false} />
            ))}
          </section>
        ))}
        {nextBefore != null && <Sentinel key={items.length} onVisible={this.loadMore} />}
        {loadingMore && <SkeletonRows count={3} />}
        {nextBefore == null && <div className="hs-end">That's everything so far</div>}
      </div>
      </SelectionScope>
    );
  }

  render() {
    return <Page heading="History">{this.renderBody()}</Page>;
  }
}

export default History;
