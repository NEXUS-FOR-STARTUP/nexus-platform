const pad = (value: number) => String(value).padStart(2, "0");

/** One date format for admin order screens: dd/MM/yyyy HH:mm (local time). */
export function formatDateTime(value: string | Date): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}
