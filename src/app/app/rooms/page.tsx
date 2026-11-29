import { getCustomerAppData } from "../../../server/platform-queries";
import CustomerRoomsExperience from "../../../components/CustomerRoomsExperience";

export default async function CustomerRoomsRoute() {
  const data = await getCustomerAppData();
  return <CustomerRoomsExperience rooms={data.assignedRooms} />;
}