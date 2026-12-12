import { User } from "../models/index.js";
import { isIdentified } from "../services/permissions.js";

// Same trust as /api/users: the caller's id comes in a header. Only named, unbanned users get through.
export const requireMember = (req, res, next) => {
  const user = User.findUser(req.get(`x-macrobeat-user`) ?? ``);
  if (!isIdentified(user) || user.banned) return res.sendStatus(403);
  req.member = user;
  next();
};
