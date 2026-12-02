import { ShopEditScreen } from "~/features/admin";

export default async function AdminShopEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShopEditScreen itemId={id} />;
}
