import { getCustomerAppData } from "../../../server/workspace-queries";
import CustomerRoomsHub from "../../../components/CustomerRoomsHub";

export default async function CustomerRoomsRoute() {
  const data = await getCustomerAppData();
  return <CustomerRoomsHub rooms={data.rooms} />;
}