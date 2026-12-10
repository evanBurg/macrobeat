import { isHost } from "./permissions.js";
import { splitDuplicates } from "./duplicate-guard.js";

/**
 * Where guest songs enter the queue: applies the duplicate guard and the fair queue when the party has them on.
 * Hosts bypass both. Returns `{ items, duplicates }`.
 */
export const createIntake = ({ engine, settings, nameOf }) => {
  const guard = (user, tracks) =>
    settings.get(`blockDuplicates`) && !isHost(user) ? splitDuplicates(engine, tracks, nameOf, user.user_name) : { fresh: tracks, duplicates: [] };

  return {
    add: (user, tracks) => {
      const { fresh, duplicates } = guard(user, tracks);
      const fair = settings.get(`fairQueue`) && !isHost(user);
      const items = fair ? engine.addFairMany(fresh, user.unique_id) : engine.addMany(fresh, user.unique_id);
      return { items, duplicates };
    },
    playNext: (user, tracks) => {
      const { fresh, duplicates } = guard(user, tracks);
      return { items: engine.playNextMany(fresh, user.unique_id), duplicates };
    }
  };
};
