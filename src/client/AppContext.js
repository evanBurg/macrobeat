import React from "react";

export const AppContext = React.createContext({
  Library: null,
  User: {
    name: undefined,
    User: undefined,
    avatarVersion: undefined
  },
  sources: { deezer: true, spotify: { on: false } }
});
