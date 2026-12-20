export function formatTime(hour: number) {
  const totalMinutes = Math.round(hour * 60);
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

export function getSuggestedEventTimes(date: string, today: string, now = new Date()) {
  let startMinutes = 9 * 60;
  if (date === today) {
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    startMinutes = Math.max(startMinutes, Math.ceil(currentMinutes / 15) * 15);
  }
  startMinutes = Math.min(startMinutes, 23 * 60);
  const endMinutes = Math.min(startMinutes + 60, 23 * 60 + 59);
  return {
    start: `${String(Math.floor(startMinutes / 60)).padStart(2, "0")}:${String(startMinutes % 60).padStart(2, "0")}`,
    end: `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`,
  };
}

export function timeToHours(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours + minutes / 60;
}

export function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}
