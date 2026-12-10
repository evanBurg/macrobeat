import { Router } from "express";
import { User } from "../models/index.js";

const router = Router();

router.get(`/check-taken/:userName`, (req, res) => {
  res.send(User.isUserNameTaken(req.params.userName));
});

export default router;
