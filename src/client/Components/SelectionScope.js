import React, { createContext, useMemo, useRef } from "react";

export const ScopeContext = createContext(null);

// Marks one list so its rows can Select all. The scope reads the latest songs and remove handler when asked.
const SelectionScope = ({ id, songs, onRemove, children }) => {
  const live = useRef({});
  live.current = { songs, onRemove };
  const scope = useMemo(
    () => ({
      id,
      get songs() {
        return live.current.songs;
      },
      get remove() {
        return live.current.onRemove;
      }
    }),
    [id]
  );
  return <ScopeContext.Provider value={scope}>{children}</ScopeContext.Provider>;
};

export default SelectionScope;
