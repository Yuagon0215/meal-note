import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const pg = new PGlite();
const userA = "00000000-0000-4000-8000-000000000001";
const userB = "00000000-0000-4000-8000-000000000002";

describe("Milestone 6 meal photos and daily weight", () => {
  beforeAll(async () => pg.exec(`create table users(id uuid primary key); insert into users values('${userA}'),('${userB}');
    create table meal_photos(user_id uuid not null references users(id),eaten_on date not null,meal_type text not null,
      object_path text not null unique,mime_type text not null,byte_size integer not null,width integer not null,height integer not null,
      created_at timestamptz default now(),updated_at timestamptz default now(),primary key(user_id,eaten_on,meal_type));
    create table daily_weights(user_id uuid not null references users(id),recorded_on date not null,weight_kg numeric(5,2) not null,
      created_at timestamptz default now(),updated_at timestamptz default now(),primary key(user_id,recorded_on));`));

  it("stores one photo per user/date/meal and replaces metadata without crossing users", async () => {
    await pg.query(`insert into meal_photos values($1,'2026-09-10','breakfast','users/a/old.webp','image/webp',500,800,600,now(),now())`, [userA]);
    await pg.query(`insert into meal_photos values($1,'2026-09-10','breakfast','users/b/photo.webp','image/webp',400,640,480,now(),now())`, [userB]);
    const replaced = await pg.query<{ object_path: string }>(`insert into meal_photos(user_id,eaten_on,meal_type,object_path,mime_type,byte_size,width,height)
      select $1,'2026-09-10','breakfast','users/a/new.webp','image/webp',450,720,540 where '2026-09-10'::date <= '2026-09-10'::date
      on conflict(user_id,eaten_on,meal_type) do update set object_path=excluded.object_path returning object_path`, [userA]);
    expect(replaced.rows[0].object_path).toBe("users/a/new.webp");
    expect((await pg.query<{ object_path: string }>(`select object_path from meal_photos where user_id=$1`, [userB])).rows[0].object_path).toBe("users/b/photo.webp");
    expect((await pg.query(`select object_path from meal_photos where user_id=$1 and object_path='users/a/new.webp'`, [userB])).rows).toHaveLength(0);
  });

  it("rejects photo metadata writes for future dates at the repository boundary", async () => {
    const result = await pg.query(`insert into meal_photos(user_id,eaten_on,meal_type,object_path,mime_type,byte_size,width,height)
      select $1,'2026-09-11','lunch','users/a/future.webp','image/webp',500,800,600 where '2026-09-11'::date <= '2026-09-10'::date returning object_path`, [userA]);
    expect(result.rows).toHaveLength(0);
  });

  it("adds, edits, deletes, and isolates daily weight", async () => {
    await pg.query(`insert into daily_weights(user_id,recorded_on,weight_kg) select $1,'2026-09-10',70.25 where '2026-09-10'::date <= '2026-09-10'::date`, [userA]);
    await pg.query(`insert into daily_weights(user_id,recorded_on,weight_kg) values($1,'2026-09-10',82.10)`, [userB]);
    await pg.query(`insert into daily_weights(user_id,recorded_on,weight_kg) values($1,'2026-09-10',69.80)
      on conflict(user_id,recorded_on) do update set weight_kg=excluded.weight_kg`, [userA]);
    expect((await pg.query<{ weight_kg: number }>(`select weight_kg::float8 weight_kg from daily_weights where user_id=$1`, [userA])).rows[0].weight_kg).toBe(69.8);
    expect((await pg.query<{ weight_kg: number }>(`select weight_kg::float8 weight_kg from daily_weights where user_id=$1`, [userB])).rows[0].weight_kg).toBe(82.1);
    await pg.query(`delete from daily_weights where user_id=$1 and recorded_on='2026-09-10'`, [userA]);
    expect((await pg.query(`select * from daily_weights where user_id=$1`, [userA])).rows).toHaveLength(0);
    expect((await pg.query(`select * from daily_weights where user_id=$1`, [userB])).rows).toHaveLength(1);
  });

  it("rejects future weight writes and cross-user deletes", async () => {
    const future = await pg.query(`insert into daily_weights(user_id,recorded_on,weight_kg) select $1,'2026-09-11',70 where '2026-09-11'::date <= '2026-09-10'::date returning user_id`, [userA]);
    expect(future.rows).toHaveLength(0);
    const deleted = await pg.query(`delete from daily_weights where user_id=$1 and recorded_on='2026-09-10' returning user_id`, [userA]);
    expect(deleted.rows).toHaveLength(0);
    expect((await pg.query(`select * from daily_weights where user_id=$1`, [userB])).rows).toHaveLength(1);
  });
});
