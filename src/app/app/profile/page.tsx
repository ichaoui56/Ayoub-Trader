import { getCustomerAppData } from "../../../server/workspace-queries";
import { CustomerProfilePage } from "../../../components/customer-workspace-pages";

export default async function CustomerProfileRoute() {
  return <CustomerProfilePage data={await getCustomerAppData()} />;
}