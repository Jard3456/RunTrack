import bcrypt from "bcryptjs";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

const createToken = (userId: string) =>
  jwt.sign({}, process.env.JWT_SECRET!, { subject: userId, expiresIn: "7d" });

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

authRouter.post("/register", async (req, res) => {
  const name = text(req.body?.name);
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!name || name.length > 100) {
    res.status(400).json({ error: "Nombre no valido" });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
    res.status(400).json({ error: "Correo no valido" });
    return;
  }
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    res.status(400).json({ error: "La clave debe tener entre 8 y 72 caracteres" });
    return;
  }

  if (await prisma.user.findUnique({ where: { email } })) {
    res.status(409).json({ error: "El correo ya esta registrado" });
    return;
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      profile: { create: {} },
    },
    select: { id: true, name: true, email: true },
  });

  res.status(201).json({ user, token: createToken(user.id) });
});

authRouter.post("/login", async (req, res) => {
  const email = text(req.body?.email).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ error: "Correo o clave incorrectos" });
    return;
  }

  res.json({
    user: { id: user.id, name: user.name, email: user.email },
    token: createToken(user.id),
  });
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: res.locals.userId },
    select: { id: true, name: true, email: true, profile: true },
  });

  if (!user) {
    res.status(404).json({ error: "Usuario no encontrado" });
    return;
  }

  res.json({ user });
});
