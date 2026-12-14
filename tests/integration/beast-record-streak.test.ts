import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { RECORDED_DATES_SQL, recordStreakFromDates } from "@/lib/repositories/beast";

const pg = new PGlite();
const userA = "00000000-0000-4000-8000-000000000001";
const userB = "00000000-0000-4000-8000-000000000002";

async function recordState(userId:string,today:string) {
  const result=await pg.query<{date:string}>(RECORDED_DATES_SQL,[userId,today]);
  return recordStreakFromDates(result.rows.map(row=>row.date),today);
}

describe("Beast Mode record streak data",()=>{
  beforeAll(async()=>pg.exec(`
    create table foods(id uuid primary key,deleted_at timestamptz);
    create table meal_items(id uuid primary key default gen_random_uuid(),user_id uuid not null,eaten_on date not null,food_id uuid references foods(id) on delete set null);
    create index meal_items_user_day_idx on meal_items(user_id,eaten_on,id);
    insert into foods values('10000000-0000-4000-8000-000000000001',null);
    insert into meal_items(user_id,eaten_on,food_id) values
      ('${userA}','2026-11-17','10000000-0000-4000-8000-000000000001'),
      ('${userA}','2026-11-18','10000000-0000-4000-8000-000000000001'),
      ('${userA}','2026-11-18','10000000-0000-4000-8000-000000000001'),
      ('${userB}','2026-11-19','10000000-0000-4000-8000-000000000001');
  `));

  it("derives distinct record days from the requested owner only",async()=>{
    expect(await recordState(userA,"2026-11-19")).toEqual({days:2,totalDays:2,recordedToday:false,endsOn:"2026-11-18"});
    expect(await recordState(userB,"2026-11-19")).toEqual({days:1,totalDays:1,recordedToday:true,endsOn:"2026-11-19"});
  });

  it("reflects past-date additions, full-day deletion, and yesterday-copy rows from current data",async()=>{
    await pg.query(`insert into meal_items(user_id,eaten_on,food_id) values($1,'2026-11-16',null)`,[userA]);
    expect((await recordState(userA,"2026-11-19")).days).toBe(3);
    await pg.query(`delete from meal_items where user_id=$1 and eaten_on='2026-11-17'`,[userA]);
    expect(await recordState(userA,"2026-11-19")).toEqual({days:1,totalDays:2,recordedToday:false,endsOn:"2026-11-18"});
    await pg.query(`insert into meal_items(user_id,eaten_on,food_id) select user_id,'2026-11-19',food_id from meal_items where user_id=$1 and eaten_on='2026-11-18' limit 1`,[userA]);
    expect((await recordState(userA,"2026-11-19")).recordedToday).toBe(true);
  });

  it("keeps a historical meal record after its dictionary food is soft-deleted",async()=>{
    await pg.query(`update foods set deleted_at=now() where id='10000000-0000-4000-8000-000000000001'`);
    const state=await recordState(userA,"2026-11-19");
    expect(state.totalDays).toBe(3);
    expect(state.days).toBe(2);
  });
});
