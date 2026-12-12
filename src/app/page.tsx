import { DEFAULT_PLAYER } from "@/lib/curriculum";
import BiologyCommandCenter from "@/components/BiologyCommandCenter";
import { getBootstrapDataAsync } from "@/lib/bootstrap";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialData = await getBootstrapDataAsync(DEFAULT_PLAYER);
  return <BiologyCommandCenter initialData={initialData} />;
}
