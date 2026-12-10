import { Router } from "express";
import { social } from "../services/index.js";

const router = Router();

router.get(`/statuses`, (req, res) => res.json(social.listStatuses()));

export default router;
