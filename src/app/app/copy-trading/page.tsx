import { getCustomerCopyTradingData } from "../../../server/copy-trading-queries";
import CopyTradingCustomerPage from "../../../components/CopyTradingCustomerPage";

export default async function CopyTradingPage() {
  return <CopyTradingCustomerPage data={await getCustomerCopyTradingData()} />;
}
