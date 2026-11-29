import CopyTradingAdminPage from "../../../components/CopyTradingAdminPage";
import { getCopyTradingAdminData } from "../../../server/copy-trading-queries";

export default async function CopyTradingAdminRoute({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; broker?: string; registrationType?: string; sort?: string; page?: string; pageSize?: string }> }) {
  const params = await searchParams;
  const filters = {
    q: params.q,
    status: params.status,
    broker: params.broker,
    registrationType: params.registrationType,
    sort: params.sort,
    page: params.page ? Number(params.page) : 1,
    pageSize: params.pageSize ? Number(params.pageSize) : 20,
  };
  const data = await getCopyTradingAdminData(filters);
  return <CopyTradingAdminPage data={data} filters={{ q: params.q ?? "", status: params.status ?? "all", broker: params.broker ?? "all", registrationType: params.registrationType ?? "all" }} />;
}
