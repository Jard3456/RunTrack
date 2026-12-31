import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const profileRouter = Router();
profileRouter.use(requireAuth);

const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
const DISTANCES = ["FIVE_K", "TEN_K", "HALF_MARATHON", "MARATHON"] as const;

// Campo opcional: undefined = no cambiar, null = valor no valido
function inRange(value: unknown, min: number, max: number) {
  if (value === undefined || value === "") return undefined;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

profileRouter.get("/", async (_req, res) => {
  const userId: string = res.locals.userId;
  const [profile, records, plans] = await Promise.all([
    prisma.runnerProfile.findUnique({ where: { userId } }),
    prisma.personalRecord.findMany({ where: { userId } }),
    prisma.trainingPlan.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { sessions: { select: { status: true } } },
    }),
  ]);

  res.json({
    profile,
    records: records.map((r) => ({ distance: r.distance, timeSeconds: r.timeSeconds })),
    plans: plans.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      targetDate: p.targetDate,
      completed: p.sessions.filter((s) => s.status === "COMPLETED").length,
      total: p.sessions.length,
    })),
  });
});

profileRouter.put("/", async (req, res) => {
  const { level, birthDate } = req.body ?? {};
  const weightKg = inRange(req.body?.weightKg, 25, 300);
  const heightCm = inRange(req.body?.heightCm, 100, 250);
  const weeklyKm = inRange(req.body?.weeklyKm, 0, 300);
  const days = inRange(req.body?.weeklyAvailableDays, 1, 7);
  const birth = birthDate ? new Date(`${birthDate}T12:00:00Z`) : undefined;

  const invalid = [weightKg, heightCm, weeklyKm, days].includes(null) ||
    (level !== undefined && !LEVELS.includes(level)) ||
    (days !== undefined && !Number.isInteger(days)) ||
    (birth !== undefined && (Number.isNaN(birth.getTime()) || birth > new Date() || birth.getUTCFullYear() < 1900));

  if (invalid) {
    res.status(400).json({ error: "Revisa los datos del perfil" });
    return;
  }

  const profile = await prisma.runnerProfile.update({
    where: { userId: res.locals.userId },
    data: {
      ...(level ? { level } : {}),
      ...(weightKg != null ? { weightKg } : {}),
      ...(heightCm != null ? { heightCm } : {}),
      ...(weeklyKm != null ? { weeklyKm } : {}),
      ...(days != null ? { weeklyAvailableDays: days } : {}),
      ...(birth ? { birthDate: birth } : {}),
    },
  });

  res.json({ profile });
});

// Marca personal anotada a mano (una por distancia)
profileRouter.put("/records", async (req, res) => {
  const { distance } = req.body ?? {};
  const timeSeconds = Number(req.body?.timeSeconds);

  if (!DISTANCES.includes(distance) || !Number.isInteger(timeSeconds) || timeSeconds < 600 || timeSeconds > 36000) {
    res.status(400).json({ error: "Marca no valida (usa h:mm:ss o mm:ss)" });
    return;
  }

  const userId: string = res.locals.userId;
  await prisma.$transaction([
    prisma.personalRecord.deleteMany({ where: { userId, distance } }),
    prisma.personalRecord.create({ data: { userId, distance, timeSeconds, achievedAt: new Date() } }),
  ]);

  res.json({ saved: true });
});
