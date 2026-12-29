import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const profileRouter = Router();

profileRouter.put("/weight", requireAuth, async (req, res) => {
  const weightKg = Number(req.body?.weightKg);

  if (!(weightKg >= 25 && weightKg <= 300)) {
    res.status(400).json({ error: "weightKg debe estar entre 25 y 300" });
    return;
  }

  const profile = await prisma.runnerProfile.update({
    where: { userId: res.locals.userId },
    data: { weightKg },
  });

  res.json({ profile });
});
