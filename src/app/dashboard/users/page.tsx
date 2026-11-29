import { getPlatformRooms, getPlatformUsers } from "../../../server/platform-queries";
import { PlatformUsersPage } from "../../../components/PlatformAdminPages";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; privateRooms?: string; copyTrading?: string; membership?: string; meetings?: string; sort?: string; page?: string; pageSize?: string; view?: string }> }) {
  const params = await searchParams;
  const { view, ...filters } = params;
  const [users, roomRecords] = await Promise.all([
    getPlatformUsers({
      ...filters,
      page: params.page ? Number(params.page) : 1,
      pageSize: params.pageSize ? Number(params.pageSize) : 20,
    }),
    getPlatformRooms(),
  ]);
  const rooms = roomRecords.filter((room) => room.isPublished).map(({ id, name, category }) => ({ id, name, category }));
  const createViewHref = (nextView: "table" | "grid") => {
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) query.set(key, value);
    });
    query.set("view", nextView);
    return `?${query.toString()}`;
  };

  return <PlatformUsersPage users={users} rooms={rooms} view={view === "grid" ? "grid" : "table"} viewHrefs={{ table: createViewHref("table"), grid: createViewHref("grid") }} />;
}