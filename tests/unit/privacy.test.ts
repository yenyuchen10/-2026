import { describe, expect, it } from "vitest";
import { viewScheduleForMember } from "../../lib/schedules";

describe("group schedule privacy projection", () => {
  const members = ["member-a", "member-b"];
  const privateSchedule = {
    id: "private-1",
    title: "家庭私事",
    category: "娛樂",
    notes: "不應提供給其他成員的備註",
  };

  it("AC-4.1-1 masks private title and category for another group member", () => {
    const result = viewScheduleForMember(
      privateSchedule,
      "member-b",
      "member-a",
      members,
    );

    expect(result).toEqual({
      id: "private-1",
      title: "忙碌中",
      category: "忙碌中",
    });
    expect(result).not.toHaveProperty("notes");
  });

  it("AC-4.1-3 allows the owner to view their own schedule details", () => {
    expect(viewScheduleForMember(
      privateSchedule,
      "member-a",
      "member-a",
      members,
    )).toEqual(privateSchedule);
  });

  it("allows another member to see details only when the schedule is shared", () => {
    expect(viewScheduleForMember(
      { ...privateSchedule, publicToGroup: true },
      "member-b",
      "member-a",
      members,
    )).toEqual({
      id: "private-1",
      title: "家庭私事",
      category: "娛樂",
      notes: "不應提供給其他成員的備註",
    });
  });

  it("AC-4.1-4 returns no schedule projection to a non-member", () => {
    expect(viewScheduleForMember(
      privateSchedule,
      "outsider",
      "member-a",
      members,
    )).toBeNull();
  });
});
