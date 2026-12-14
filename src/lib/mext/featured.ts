export type FeaturedFoodConfig = {
  sourceCode: string;
  displayName: string;
  foodState: string;
  searchPriority: number;
  aliases: string[];
};

export const FEATURED_FOODS: FeaturedFoodConfig[] = [
  { sourceCode: "01088", displayName: "白米", foodState: "炊飯後", searchPriority: 130, aliases: ["ご飯", "ごはん", "白ごはん"] },
  { sourceCode: "12004", displayName: "卵", foodState: "全卵・生", searchPriority: 125, aliases: ["たまご", "全卵"] },
  { sourceCode: "04046", displayName: "納豆", foodState: "糸引き納豆", searchPriority: 120, aliases: ["糸引き納豆"] },
  { sourceCode: "07107", displayName: "バナナ", foodState: "生", searchPriority: 115, aliases: ["ばなな"] },
  { sourceCode: "13003", displayName: "牛乳", foodState: "普通牛乳", searchPriority: 110, aliases: ["普通牛乳", "ミルク"] },
  { sourceCode: "11220", displayName: "鶏むね肉", foodState: "若どり・皮なし・生", searchPriority: 105, aliases: ["鶏胸肉", "むね肉", "鳥むね肉"] },
  { sourceCode: "11227", displayName: "鶏ささみ", foodState: "若どり・生", searchPriority: 100, aliases: ["ささみ", "鶏ササミ"] },
  { sourceCode: "10134", displayName: "鮭", foodState: "しろさけ・生", searchPriority: 95, aliases: ["さけ", "サケ", "しろさけ"] },
  { sourceCode: "01026", displayName: "食パン", foodState: "角形・未調理", searchPriority: 90, aliases: ["角食", "トースト用パン"] },
  { sourceCode: "01004", displayName: "オートミール", foodState: "乾燥品", searchPriority: 85, aliases: ["えんばく", "燕麦"] },
  { sourceCode: "04032", displayName: "豆腐", foodState: "木綿", searchPriority: 80, aliases: ["木綿豆腐", "もめん豆腐"] },
  { sourceCode: "02007", displayName: "さつまいも", foodState: "皮なし・蒸し", searchPriority: 75, aliases: ["サツマイモ", "薩摩芋", "蒸し芋"] },
  { sourceCode: "02019", displayName: "じゃがいも", foodState: "皮なし・水煮", searchPriority: 70, aliases: ["ジャガイモ", "馬鈴薯", "ゆでじゃがいも"] },
];

export const FEATURED_BY_CODE = new Map(FEATURED_FOODS.map((food) => [food.sourceCode, food]));
