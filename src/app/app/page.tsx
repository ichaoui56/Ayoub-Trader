import { getCustomerAppData } from "../../server/workspace-queries";
import { CustomerHomePage } from "../../components/customer-workspace-pages";

export default async function CustomerHomeRoute() {
  return <CustomerHomePage data={await getCustomerAppData()} />;
}