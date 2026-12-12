import { isHost } from "./permissions.js";
import { splitDuplicates } from "./duplicate-guard.js";
import { createRateLimiter } from "../utilities/rate-limit.js";

/**
 * Where songs enter the queue: applies the duplicate guard (guests only), the fair queue (everyone, hosts included) and the Play Next limit (guests only) when the party has them on.
 * Returns `{ items, duplicates }`, plus `limited` (a message) when Play Next is refused.
 */
export const createIntake = ({ engine, settings, nameOf, now = () => Date.now() }) => {
  const playNextLimiter = createRateLimiter({ max: 1, windowMs: 1, now });

  const guard = (user, tracks) =>
    settings.get(`blockDuplicates`) && !isHost(user) ? splitDuplicates(engine, tracks, nameOf, user.user_name) : { fresh: tracks, duplicates: [] };

  const limitFor = user => {
    if (!settings.get(`playNextLimit`) || isHost(user)) return null;
    return { max: settings.get(`playNextLimitCount`), windowMs: settings.get(`playNextLimitMinutes`) * 60 * 1000 };
  };

  return {
    add: (user, tracks) => {
      const { fresh, duplicates } = guard(user, tracks);
      const items = settings.get(`fairQueue`) ? engine.addFairMany(fresh, user.unique_id) : engine.addMany(fresh, user.unique_id);
      return { items, duplicates };
    },
    playNext: (user, tracks) => {
      const rule = limitFor(user);
      if (rule && !playNextLimiter.allows(user.unique_id, rule)) {
        const minutes = rule.windowMs / 60000;
        return { items: [], duplicates: [], limited: `You can Play Next ${rule.max} ${rule.max === 1 ? `song` : `songs`} every ${minutes} minutes. Try Add to queue instead` };
      }
      const { fresh, duplicates } = guard(user, tracks);
      const items = engine.playNextMany(fresh, user.unique_id);
      if (rule && items.length) playNextLimiter.hit(user.unique_id, rule);
      return { items, duplicates };
    }
  };
};
