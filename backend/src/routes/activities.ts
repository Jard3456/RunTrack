import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const activitiesRouter = Router();
activitiesRouter.use(requireAuth);

activitiesRouter.post("/", async (req, res) => {
  const distanceKm = Number(req.body?.distanceKm);
  const durationSeconds = Number(req.body?.durationSeconds);
  const startedAt = new Date(req.body?.startedAt ?? Date.now());

  if (!(distanceKm >= 0.01 && distanceKm <= 500)) {
    res.status(400).json({ error: "distanceKm debe estar entre 0.01 y 500" });
    return;
  }
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 172800) {
    res.status(400).json({ error: "durationSeconds no valido" });
    return;
  }
  if (Number.isNaN(startedAt.getTime())) {
    res.status(400).json({ error: "startedAt no valido" });
    return;
  }

  const rawPoints: any = req.body?.points ?? [];
  if (!Array.isArray(rawPoints) || rawPoints.length > 20000) {
    res.status(400).json({ error: "points no valido" });
    return;
  }
  const points = rawPoints.map((p: any, sequence: number) => ({
    latitude: Number(p?.latitude),
    longitude: Number(p?.longitude),
    altitude: typeof p?.altitude === "number" ? p.altitude : null,
    recordedAt: new Date(p?.recordedAt),
    sequence,
  }));
  const invalid = points.some((p) =>
    !(Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180) || Number.isNaN(p.recordedAt.getTime()));
  if (invalid) {
    res.status(400).json({ error: "points no valido" });
    return;
  }

  const userId: string = res.locals.userId;
  const profile = await prisma.runnerProfile.findUnique({ where: { userId } });
  const weightKg = profile?.weightKg ? Number(profile.weightKg) : null;

  const activity = await prisma.activity.create({
    data: {
      userId,
      source: req.body?.source === "GPS" ? "GPS" : "MANUAL",
      title: typeof req.body?.title === "string" ? req.body.title.slice(0, 100) : null,
      distanceKm,
      durationSeconds,
      averagePaceSecKm: Math.round(durationSeconds / distanceKm),
      averageSpeedKmh: Number((distanceKm / (durationSeconds / 3600)).toFixed(2)),
      // estimacion aproximada: 1.036 kcal por kg y por km
      calories: weightKg ? Math.round(weightKg * distanceKm * 1.036) : null,
      startedAt,
      endedAt: new Date(startedAt.getTime() + durationSeconds * 1000),
      points: { createMany: { data: points } },
    },
  });

  res.status(201).json({ activity });
});

activitiesRouter.get("/", async (_req, res) => {
  const activities = await prisma.activity.findMany({
    where: { userId: res.locals.userId },
    orderBy: { startedAt: "desc" },
    take: 50,
  });

  res.json({ activities });
});

// Detalle de una carrera, con su ruta GPS
activitiesRouter.get("/:id", async (req, res) => {
  const activity = await prisma.activity.findFirst({
    where: { id: String(req.params.id), userId: res.locals.userId },
    include: { points: { orderBy: { sequence: "asc" } } },
  });

  if (!activity) {
    res.status(404).json({ error: "Carrera no encontrada" });
    return;
  }
  res.json({ activity });
});

// Borra la carrera (sus puntos GPS se borran en cascada)
activitiesRouter.delete("/:id", async (req, res) => {
  const activity = await prisma.activity.findFirst({
    where: { id: String(req.params.id), userId: res.locals.userId },
  });

  if (!activity) {
    res.status(404).json({ error: "Carrera no encontrada" });
    return;
  }

  // Si completaba una sesion del plan, la sesion vuelve a quedar pendiente
  await prisma.$transaction([
    ...(activity.trainingSessionId
      ? [prisma.trainingSession.update({
          where: { id: activity.trainingSessionId },
          data: { status: "PENDING", completedAt: null },
        })]
      : []),
    prisma.activity.delete({ where: { id: activity.id } }),
  ]);

  res.json({ deleted: true });
});
