import { getPlatformRoomData } from "../../../../server/workspace-queries";
import { PrivateRoomWorkspace } from "../../../../components/PrivateRoomWorkspace";

export default async function RoomPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const { slug } = await params;
  const query = await searchParams;
  const room = await getPlatformRoomData(slug, query.page ? Number(query.page) : 1);
  return <PrivateRoomWorkspace room={room} />;
}