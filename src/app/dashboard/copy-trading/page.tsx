import CopyTradingAdminPage from "../../../components/CopyTradingAdminPage";
import { getAdminCopyTradingData } from "../../../server/copy-trading-queries";

export default async function AdminCopyTradingPage() {
  return <CopyTradingAdminPage data={await getAdminCopyTradingData()} />;
}
