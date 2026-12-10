import React from "react";

export const AppContext = React.createContext({
  Library: null,
  User: {
    name: undefined,
    User: undefined,
    img: undefined
  },
  spotifyAccess: false,
  soundcloudAccess: false
});
