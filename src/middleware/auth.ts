import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [type, token] = req.headers.authorization?.split(" ") ?? [];

  if (type !== "Bearer" || !token) {
    res.status(401).json({ error: "Falta el token" });
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!);
    if (typeof payload === "string" || !payload.sub) throw new Error("Token sin usuario");
    res.locals.userId = payload.sub;
  } catch {
    res.status(401).json({ error: "Token no valido o vencido" });
    return;
  }

  next();
}
