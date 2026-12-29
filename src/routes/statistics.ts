import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { buildStats } from "../planner/stats.js";

export const statsRouter = Router();

statsRouter.get("/", requireAuth, async (_req, res) => {
  const userId: string = res.locals.userId;

  const activities = await prisma.activity.findMany({ where: { userId } });
  const plan = await prisma.trainingPlan.findFirst({
    where: { userId, status: "ACTIVE" },
    include: { sessions: true },
  });

  // Cumplimiento: sesiones completadas entre las que ya tocaban o ya se hicieron
  const due = plan?.sessions.filter((s) => s.status !== "PENDING" || s.scheduledDate < new Date()) ?? [];
  const completed = due.filter((s) => s.status === "COMPLETED").length;

  res.json({
    ...buildStats(
      activities.map((a) => ({
        startedAt: a.startedAt,
        distanceKm: Number(a.distanceKm),
        durationSeconds: a.durationSeconds,
      })),
    ),
    plan: plan && {
      completed,
      due: due.length,
      total: plan.sessions.length,
      compliancePercent: due.length ? Math.round((completed / due.length) * 100) : null,
    },
  });
});
