import Link from "next/link";
import { requireUser } from "@/lib/auth/require-user";
import { catalogLabels, catalogViews, type CatalogState, type CatalogView } from "@/lib/food-organization";
import { formatMacro, roundCalories } from "@/lib/nutrition";
import { listOrganizedFoods } from "@/lib/repositories/foods";
import { FoodConfirmationSettings, FoodSwipeRow } from "@/components/food-organization-controls";

const stateLabels = { all: "すべて", visible: "表示中", hidden: "非表示", trash: "ゴミ箱" } as const;
const emptyLabels = { own: "該当する登録食品はありません", visible: "表示中の食品はありません", hidden: "非表示の食品はありません", trash: "ゴミ箱は空です" };

function label(value: number | null, format: (value: number) => string) {
  return value === null ? "—" : format(value);
}

export default async function OrganizeFoods({ searchParams }: {
  searchParams: Promise<{ view?: string; state?: string; q?: string; order?: string; page?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const view: CatalogView = catalogViews.find(value => value === params.view) ?? "own";
  const state = view === "own" && (params.state === "visible" || params.state === "hidden" || params.state === "trash")
    ? params.state as CatalogState : "all";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const order = params.order === "recent" ? "recent" : "name";
  const page = /^\d{1,4}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const { foods, hasNext } = await listOrganizedFoods(user.id, { view, state, query, order, page });

  function href(nextView: CatalogView, nextPage = 1) {
    const search = new URLSearchParams({ view: nextView });
    if (query) search.set("q", query);
    if (order !== "name") search.set("order", order);
    if (nextView === "own" && state !== "all") search.set("state", state);
    if (nextPage !== 1) search.set("page", String(nextPage));
    return `/foods/organize?${search}`;
  }

  return <div className="page-wrap food-organize">
    <Link href="/foods" className="text-button">食品辞書に戻る</Link>
    <section className="section-heading">
      <h1>食品の整理</h1>
      <Link className="primary link-button" href="/foods/new">＋ 自分の食品</Link>
    </section>
    <nav className="food-organize-tabs" aria-label="食品の状態">
      {catalogViews.map(tab => <Link key={tab} href={href(tab)} aria-current={view === tab ? "page" : undefined}>{catalogLabels[tab]}</Link>)}
    </nav>
    {view === "own" && <div className="food-organize-intro">
      <h2>自分が登録した食品</h2>
      <p className="muted">自分で追加した食品を一覧で確認・整理できます。</p>
    </div>}
    <form className="food-organize-filters">
      <input type="hidden" name="view" value={view} />
      <label>食品名<input name="q" type="search" defaultValue={query} maxLength={120} /></label>
      {view === "own" && <label>状態<select name="state" defaultValue={state}>
        {Object.entries(stateLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select></label>}
      <label>並び順<select name="order" defaultValue={order}><option value="name">食品名</option><option value="recent">新しい順</option></select></label>
      <button className="small-button">検索</button>
    </form>
    <FoodConfirmationSettings />
    {!foods.length && <p className="empty">{query ? "検索に一致する食品はありません" : emptyLabels[view]}</p>}
    <div className="food-list">
      {foods.map(food => {
        const own = food.ownerUserId === user.id;
        return <FoodSwipeRow id={food.id} name={food.displayName} state={food.state} own={own} key={food.id}>
          <article className="food-row food-organize-row">
          <div className="food-organize-info">
            <div className="food-title"><strong>{food.displayName}</strong>
              <span className={own ? "tag user" : "tag"}>{own ? "自分用" : "文科省"}</span>
              {food.isFavorite && <span className="tag" aria-label="お気に入り">★</span>}
              {view === "own" && <span className="tag">{catalogLabels[food.state]}</span>}
            </div>
            <p>{food.basisQuantity}{food.basisUnit}あたり · {label(food.calories, value => String(roundCalories(value)))} kcal</p>
            <p>P {label(food.proteinG, formatMacro)} / F {label(food.fatG, formatMacro)} / C {label(food.carbsG, formatMacro)}</p>
          </div>
          <div className="food-row-actions">
            {own && food.state !== "trash" && <Link className="small-button link-button" href={`/foods/${food.id}`}>編集</Link>}
          </div>
          </article>
        </FoodSwipeRow>;
      })}
    </div>
    {(page > 1 || hasNext) && <nav className="food-organize-pagination" aria-label="食品一覧のページ">
      {page > 1 && <Link className="small-button link-button" href={href(view, page - 1)}>前へ</Link>}
      <span>{page}ページ</span>
      {hasNext && <Link className="small-button link-button" href={href(view, page + 1)}>次へ</Link>}
    </nav>}
  </div>;
}
