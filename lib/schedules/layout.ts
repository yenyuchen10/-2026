import type { ScheduleItem } from "./types";

// 同一時段重疊的行程並排顯示
export function layoutLanes(dayItems: ScheduleItem[]) {
  const result: { item: ScheduleItem; lane: number; lanes: number }[] = [];
  let cluster: { item: ScheduleItem; lane: number; lanes: number }[] = [];
  let laneEnds: number[] = [];
  const flush = () => {
    cluster.forEach((entry) => result.push({ ...entry, lanes: laneEnds.length }));
    cluster = [];
    laneEnds = [];
  };
  for (const item of [...dayItems].sort((left, right) => left.start - right.start)) {
    if (cluster.length && item.start >= Math.max(...laneEnds)) flush();
    const free = laneEnds.findIndex((end) => end <= item.start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = item.end;
    cluster.push({ item, lane, lanes: 1 });
  }
  flush();
  return result;
}
