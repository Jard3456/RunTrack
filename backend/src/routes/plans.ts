import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { generatePlan, type PlanInput, type PlannedSession } from "../planner/generator.js";

export const plansRouter = Router();
plansRouter.use(requireAuth);

plansRouter.post("/", async (req, res) => {
  const { goal, days, targetDate, weeklyKm, current5kSeconds, healthOk } = req.body ?? {};

  if (healthOk !== true) {
    res.status(400).json({ error: "Con lesiones o problemas de salud, consulta a un profesional antes de crear un plan" });
    return;
  }
  const date = new Date(`${targetDate}T12:00:00Z`);
  if ((goal !== "FIRST_5K" && goal !== "IMPROVE_5K") || !Array.isArray(days) || Number.isNaN(date.getTime())) {
    res.status(400).json({ error: "Revisa goal, days y targetDate (AAAA-MM-DD)" });
    return;
  }

  const now = new Date();
  const input: PlanInput = {
    goal,
    days,
    targetDate: date,
    today: new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 12)),
    weeklyKm: Number(weeklyKm ?? 0),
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
  const [, plan] = await prisma.$transaction([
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
