import { requireUser } from "@/lib/auth/require-user";
import { logout } from "@/app/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { AppShell } from "@/components/app-shell";
import { FoodSearchIndexProvider } from "@/components/food-search-index-provider";
import { FoodOrganizationProvider } from "@/components/food-organization-provider";
import { getBeastSettings } from "@/lib/repositories/beast";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const beast = await getBeastSettings(user.id);
  return <FoodSearchIndexProvider userId={user.id} catalogRevision={user.foodCatalogRevision}>
    <AppShell beastMode={beast.enabled} account={<>
      <span>{user.displayName || user.username}</span>
      <form action={logout}><SubmitButton className="text-button" pendingLabel="ログアウト中…">ログアウト</SubmitButton></form>
    </>}>
      <FoodOrganizationProvider key={user.id} preferences={{ hide: user.skipFoodHideConfirmation, trash: user.skipFoodTrashConfirmation }}>
        {children}
      </FoodOrganizationProvider>
    </AppShell>
  </FoodSearchIndexProvider>;
}
