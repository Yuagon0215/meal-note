export const BEAST_MESSAGES = {
  0:["まだまだこれから！","一歩ずついこう！","今日も積み上げよう！"],
  1:["いい調子！","ナイススタート！","今日の一歩、いい感じ！"],
  2:["キレてる！","バリバリ！","ナイスバルク！","はい！ズドーン！"],
  3:["仕上がっているよ！","でかいよ！","いい血管出てるよ！"],
  4:["上腕二頭筋ナイス！チョモランマ！","よ！阿修羅像！","その筋肉は縄文杉！"],
  5:["国立筋肉博物館！","筋肉の前方後円墳か！","マッチョの豊洲市場！"],
} as const;
export type BeastTier=keyof typeof BEAST_MESSAGES;
export function beastTier(days:number):BeastTier{return days>=30?5:days>=14?4:days>=7?3:days>=3?2:days>=1?1:0}
function hash(value:string){let h=2166136261;for(const c of value){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function beastMessage(days:number,seed:string){const pool=BEAST_MESSAGES[beastTier(days)];return pool[hash(seed)%pool.length]}
export function beastMotion(seed:string):"curl"|"squat"|"bench"{return (["curl","squat","bench"] as const)[hash(`${seed}:motion`)%3]}
