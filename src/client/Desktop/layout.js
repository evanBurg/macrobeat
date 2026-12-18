export const WIDE_MIN = 1200;
export const WIDE_QUERY = `(min-width: ${WIDE_MIN}px)`;

export const isWide = width => width >= WIDE_MIN;

export const readWide = (win = window) => (win.matchMedia ? win.matchMedia(WIDE_QUERY).matches : isWide(win.innerWidth));

export const PANEL_TABS = [
  { id: "queue", label: "Up Next" },
  { id: "chat", label: "Chat" }
];

// Chat lives in the side panel on the wide layout, so the Chat tab opens it there instead of a page
export const chatVisible = ({ wide, tab, panelTab, chatTab }) => (wide ? panelTab === "chat" : tab === chatTab);

// Landing on a wide screen with the Chat page open moves it into the panel
export const widen = ({ tab, chatTab }) => (tab === chatTab ? { tab: 0, panelTab: "chat" } : null);

export const progressPct = (seconds, duration) => (duration > 0 ? Math.max(0, Math.min(100, (seconds / duration) * 100)) : 0);
