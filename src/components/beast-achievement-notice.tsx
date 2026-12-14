"use client";
import Link from "next/link";
import { useState } from "react";
export function BeastAchievementNotice(){const[open,setOpen]=useState(true);if(!open)return null;return <aside className="beast-notice" role="status" aria-label="PFC目標達成"><strong>今日のPFC目標を達成！</strong><p>ダッシュボードでストリークをチェック！</p><div><button className="text-button" onClick={()=>setOpen(false)}>あとで</button><Link className="primary" href="/beast">ダッシュボードへ</Link></div></aside>}
