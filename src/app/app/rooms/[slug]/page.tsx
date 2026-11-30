import { getCustomerRoomData } from "../../../../server/workspace-queries";
import { getCustomerAppData } from "../../../../server/workspace-queries";
import CustomerRoomsHub from "../../../../components/CustomerRoomsHub";

export default async function CustomerRoomRoute({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [data, room] = await Promise.all([getCustomerAppData(), getCustomerRoomData(slug)]);
  return <CustomerRoomsHub rooms={data.rooms} selectedRoom={room} />;
}