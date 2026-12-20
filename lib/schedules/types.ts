export type Category = {
  id: string;
  name: string;
  color: string;
  softColor: string;
};

export type ScheduleItem = {
  id: string;
  title: string;
  category: string;
  date: string;
  start: number;
  end: number;
  group?: boolean;
  groupId?: string;
  ownerId?: string;
  masked?: boolean;
  fixed?: boolean;
};

export type GroupMember = {
  id: string;
  name: string;
};

export type GroupInfo = {
  id: string;
  name: string;
  members: GroupMember[];
};

export type AssistantScope = "personal" | "group";
export type Proposal = Omit<ScheduleItem, "id"> & { repeatSeriesId?: string; locked?: boolean };
export type RescheduleMove = { item: ScheduleItem; date: string; start: number; end: number };
export type PendingReschedule = { movements: RescheduleMove[]; signature: string };
export type LongRepeatSeries = { id: string; indices: number[]; items: Proposal[] };
export type PendingSlotConflict = {
  preferred: Proposal[];
  conflicts: ScheduleItem[];
  alternatives: { proposalIndex: number; proposal: Proposal }[];
  canReplace: boolean;
  requestText: string;
};
export type ButlerRequest = { text: string; rejected: { date: string; start: number; end: number }[] };
export type AvailabilityQuery = {
  dateKeys: string[];
  durationHours: number;
  groupId: string | null;
  groupName: string | null;
  isGroupQuery: boolean;
  periodLabel: string;
};
