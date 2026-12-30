export const C = {
  bg: "#0d0e11",
  card: "#181a1f",
  card2: "#22252c",
  line: "#2a2e36",
  text: "#ffffff",
  muted: "#8d939f",
  lime: "#c8ff1a",
  ink: "#0d0e11",
  teal: "#22c1c3",
  red: "#ff5d5d",
};

export const DAY_NAMES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const num = (value: string) => Number(value.replace(",", "."));

export function time(total: number) {
  const s = Math.round(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// Mediodia para que una fecha de calendario no cambie de dia
export const calendarDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export const mondayOf = (date: Date) => addDays(date, -((date.getDay() + 6) % 7));

export const shortDate = (date: Date) => `${date.getDate()} ${MONTHS[date.getMonth()]}`;
