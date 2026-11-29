import { getCustomerAppData } from "../../../../server/platform-queries";
import CustomerRoomsExperience from "../../../../components/CustomerRoomsExperience";

export default async function CustomerRoomRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCustomerAppData();
  return <CustomerRoomsExperience rooms={data.assignedRooms} initialSlug={slug} />;
}