import {describe,expect,it} from "vitest";
import {beastMessage,beastMotion,beastTier} from "@/lib/beast-messages";
import {recordStreakFromDates,streakEndingAt} from "@/lib/repositories/beast";

describe("beast mode rules",()=>{
  it("assigns increasingly energetic tiers",()=>{expect([0,1,3,7,14,30].map(beastTier)).toEqual([0,1,2,3,4,5])});
  it("keeps message and motion stable for the same achievement",()=>{expect(beastMessage(7,"u:2026-11-19")).toBe(beastMessage(7,"u:2026-11-19"));expect(beastMotion("u:2026-11-19")).toBe(beastMotion("u:2026-11-19"))});
  it("counts only contiguous achievement days ending at the requested date",()=>{const dates=new Set(["2026-11-19","2026-11-18","2026-11-17","2026-11-15"]);expect(streakEndingAt(dates,"2026-11-19")).toBe(3);expect(streakEndingAt(dates,"2026-11-16")).toBe(0)});
  it("counts a record streak through today when today has a meal",()=>{expect(recordStreakFromDates(["2026-11-19","2026-11-18","2026-11-17","2026-11-10"],"2026-11-19")).toEqual({days:3,totalDays:4,recordedToday:true,endsOn:"2026-11-19"})});
  it("keeps yesterday's record streak open while today is still unrecorded",()=>{expect(recordStreakFromDates(["2026-11-18","2026-11-17","2026-11-16"],"2026-11-19")).toEqual({days:3,totalDays:3,recordedToday:false,endsOn:"2026-11-18"})});
  it("returns zero when neither today nor yesterday was recorded while preserving the cumulative total",()=>{expect(recordStreakFromDates(["2026-11-17","2026-11-10"],"2026-11-19")).toEqual({days:0,totalDays:2,recordedToday:false,endsOn:null})});
  it("counts the first recorded day and de-duplicates multiple foods on one day",()=>{expect(recordStreakFromDates(["2026-11-19","2026-11-19"],"2026-11-19")).toEqual({days:1,totalDays:1,recordedToday:true,endsOn:"2026-11-19"})});
  it("recalculates from current meal dates after a historical day is added or fully deleted",()=>{expect(recordStreakFromDates(["2026-11-19","2026-11-18"],"2026-11-19").days).toBe(2);expect(recordStreakFromDates(["2026-11-19","2026-11-18","2026-11-17"],"2026-11-19").days).toBe(3);expect(recordStreakFromDates(["2026-11-19","2026-11-17"],"2026-11-19").days).toBe(1)});
});
