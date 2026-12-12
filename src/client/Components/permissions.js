// Mirrors the server's rule: guests may only touch songs they added
export const ownsSong = (userID, song) => !!userID && !!song && !!song.addedBy && song.addedBy === userID;

export const canEditSong = (isHost, userID, song) => !!isHost || ownsSong(userID, song);

export const HOST = "host";

export const isHostRole = role => role === HOST;

// Demoting the last host would leave nobody in charge
export const lastHost = (people, id) => {
  const hosts = people.filter(person => person.role === HOST && !person.banned);
  return hosts.length === 1 && hosts[0].id === id;
};
