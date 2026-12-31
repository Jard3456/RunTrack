import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { generatePlan, type PlanInput, type PlannedSession } from "../planner/generator.js";
import { startingVolume } from "../planner/volume.js";

export const plansRouter = Router();
plansRouter.use(requireAuth);

async function volumeFor(userId: string) {
  const [profile, activities] = await Promise.all([
    prisma.runnerProfile.findUnique({ where: { userId } }),
    prisma.activity.findMany({
      where: { userId, startedAt: { gte: new Date(Date.now() - 28 * 86_400_000) } },
      select: { startedAt: true, distanceKm: true },
    }),
  ]);
  const level = profile?.level ?? "BEGINNER";
  const runs = activities.map((a) => ({ startedAt: a.startedAt, distanceKm: Number(a.distanceKm) }));
  return { level, ...startingVolume(level, runs, new Date()) };
}

// Para mostrar al usuario desde cuantos km arrancara su plan
plansRouter.get("/starting-volume", async (_req, res) => {
  const profile = await prisma.runnerProfile.findUnique({ where: { userId: res.locals.userId } });
  res.json({ ...(await volumeFor(res.locals.userId)), sessionsPerWeek: profile?.weeklyAvailableDays ?? 3 });
});

plansRouter.post("/", async (req, res) => {
  const { goal, days, sessionsPerWeek, targetDate, current5kSeconds, healthOk } = req.body ?? {};

  if (healthOk !== true) {
    res.status(400).json({ error: "Con lesiones o problemas de salud, consulta a un profesional antes de crear un plan" });
    return;
  }
  const date = new Date(`${targetDate}T12:00:00Z`);
  if ((goal !== "FIRST_5K" && goal !== "IMPROVE_5K") || !Array.isArray(days) || Number.isNaN(date.getTime())) {
    res.status(400).json({ error: "Revisa goal, days y targetDate (AAAA-MM-DD)" });
    return;
  }

  const { weeklyKm } = await volumeFor(res.locals.userId);
  if (goal === "IMPROVE_5K" && weeklyKm < 10) {
    res.status(400).json({
      error: `Tu promedio reciente es ${weeklyKm} km por semana y para mejorar tu marca se necesitan 10. ` +
        "Elige Mis primeros 5 km o suma más carreras.",
    });
    return;
  }

  const now = new Date();
  const input: PlanInput = {
    goal,
    days,
    sessionsPerWeek: Number(sessionsPerWeek),
    targetDate: date,
    today: new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12)),
    weeklyKm,
    ...(current5kSeconds ? { current5kSeconds: Number(current5kSeconds) } : {}),
  };

  let sessions: PlannedSession[];
  try {
    sessions = generatePlan(input);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }

  const userId: string = res.locals.userId;
  const [, , plan] = await prisma.$transaction([
    prisma.runnerProfile.updateMany({ where: { userId }, data: { weeklyAvailableDays: input.sessionsPerWeek } }),
    prisma.trainingPlan.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "CANCELLED" } }),
    prisma.trainingPlan.create({
      data: {
        userId,
        goal: input.goal,
        name: input.goal === "FIRST_5K" ? "Mis primeros 5 km" : "Mejorar mi marca en 5 km",
        targetDistanceKm: 5,
        startDate: sessions[0]!.scheduledDate,
        targetDate: date,
        sessions: { create: sessions },
      },
      include: { sessions: { orderBy: { scheduledDate: "asc" } } },
    }),
  ]);

  res.status(201).json({ plan });
});

plansRouter.get("/active", async (_req, res) => {
  const plan = await prisma.trainingPlan.findFirst({
    where: { userId: res.locals.userId, status: "ACTIVE" },
    include: { sessions: { orderBy: { scheduledDate: "asc" } } },
  });

  if (!plan) {
    res.status(404).json({ error: "No tienes un plan activo" });
    return;
  }
  res.json({ plan });
});
