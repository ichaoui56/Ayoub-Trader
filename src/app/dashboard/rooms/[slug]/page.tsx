import { getPlatformRoomData } from "../../../../server/platform-queries";
import { PrivateRoomWorkspace } from "../../../../components/PrivateRoomWorkspace";

export default async function RoomPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const room = await getPlatformRoomData(slug);
  return <PrivateRoomWorkspace room={room} />;
}