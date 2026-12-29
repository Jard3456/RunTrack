import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { reduceLoad } from "../planner/adjust.js";

export const sessionsRouter = Router();
sessionsRouter.use(requireAuth);

sessionsRouter.post("/:id/complete", async (req, res) => {
  const distanceKm = Number(req.body?.distanceKm);
  const durationSeconds = Number(req.body?.durationSeconds);
  const effort = Number(req.body?.effort);

  if (!(distanceKm >= 0.01 && distanceKm <= 500) || !Number.isInteger(durationSeconds) ||
      durationSeconds < 1 || durationSeconds > 172800 || !Number.isInteger(effort) || effort < 1 || effort > 10) {
    res.status(400).json({ error: "Revisa distanceKm, durationSeconds y effort (1 a 10)" });
    return;
  }

  const userId: string = res.locals.userId;
  const session = await prisma.trainingSession.findFirst({
    where: { id: String(req.params.id), trainingPlan: { userId, status: "ACTIVE" } },
  });

  if (!session) {
    res.status(404).json({ error: "Sesion no encontrada" });
    return;
  }
  if (session.status !== "PENDING") {
    res.status(409).json({ error: "Esta sesion ya fue registrada" });
    return;
  }

  const profile = await prisma.runnerProfile.findUnique({ where: { userId } });
  const weightKg = profile?.weightKg ? Number(profile.weightKg) : null;
  const now = new Date();

  await prisma.$transaction([
    prisma.activity.create({
      data: {
        userId,
        trainingSessionId: session.id,
        source: "MANUAL",
        title: session.title,
        distanceKm,
        durationSeconds,
        perceivedEffort: effort,
        averagePaceSecKm: Math.round(durationSeconds / distanceKm),
        averageSpeedKmh: Number((distanceKm / (durationSeconds / 3600)).toFixed(2)),
        calories: weightKg ? Math.round(weightKg * distanceKm * 1.036) : null,
        startedAt: new Date(now.getTime() - durationSeconds * 1000),
        endedAt: now,
      },
    }),
    prisma.trainingSession.update({
      where: { id: session.id },
      data: { status: "COMPLETED", completedAt: now },
    }),
  ]);

  const recent = await prisma.activity.findMany({
    where: { trainingSession: { trainingPlanId: session.trainingPlanId } },
    orderBy: { createdAt: "desc" },
    take: 2,
  });
  const upcoming = await prisma.trainingSession.findMany({
    where: { trainingPlanId: session.trainingPlanId, status: "PENDING", scheduledDate: { gt: session.scheduledDate } },
    orderBy: { scheduledDate: "asc" },
    take: 3,
  });

  const changes = reduceLoad(
    recent.map((a) => a.perceivedEffort ?? 0),
    upcoming.map((s) => ({
      id: s.id,
      description: s.description,
      targetDistanceKm: s.targetDistanceKm === null ? null : Number(s.targetDistanceKm),
      targetDurationMin: s.targetDurationMin,
    })),
  );

  await prisma.$transaction(
    changes.map(({ id, ...data }) => prisma.trainingSession.update({ where: { id }, data })),
  );

  res.status(201).json({ completed: true, adjustedSessions: changes.length });
});
