import Link from "next/link";
import { ArrowRight, CalendarDays, DoorOpen, LockKeyhole, MessageSquareText, ShieldCheck } from "lucide-react";
import type { getCustomerAppData, getCustomerRoomData } from "../server/workspace-queries";
import VipProfileForm from "./VipProfileForm";

type CustomerData = Awaited<ReturnType<typeof getCustomerAppData>>;
type CustomerRoomData = Awaited<ReturnType<typeof getCustomerRoomData>>;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function membershipIsValid(membership: CustomerData["memberships"][number]) {
  return membership.status === "ACTIVE" && new Date(membership.expiresAt) > new Date();
}

export function CustomerHomePage({ data }: { data: CustomerData }) {
  const activeMembership = data.memberships.find(membershipIsValid);
  return <div className="client-page client-home">
    <header className="client-welcome"><div><p className="client-eyebrow">PRIVATE ACCOUNT</p><h1>Welcome back, <span>{data.client.firstName}</span></h1><p>Your account and room access.</p></div><ShieldCheck size={23} /></header>
    <section className="client-stat-grid" aria-label="Account overview">
      <article><span className="client-stat-icon"><DoorOpen size={18} /></span><div><small>Rooms you can access</small><strong>{data.rooms.length}</strong></div></article>
      <article><span className="client-stat-icon"><LockKeyhole size={18} /></span><div><small>Membership</small><strong>{activeMembership ? "Active" : "Inactive"}</strong></div></article>
      <article><span className="client-stat-icon"><MessageSquareText size={18} /></span><div><small>Member since</small><strong>{dateLabel(data.client.createdAt.toISOString())}</strong></div></article>
    </section>
    <section className="client-section client-home-rooms"><div className="client-section-heading"><div><p className="client-eyebrow">ROOM ACCESS</p><h2>My rooms</h2></div><Link href="/app/rooms">View rooms <ArrowRight size={14} /></Link></div>
      {data.rooms.length ? <div className="client-room-list">{data.rooms.map((room) => <article className="client-room-card is-authorized" key={room.id}><div className={`client-room-cover${room.coverImage ? "" : " is-placeholder"}`}>{room.coverImage ? <img src={room.coverImage} alt="" /> : <DoorOpen size={24} />}</div><div className="client-room-card-body"><div className="client-room-card-top"><div><p className="client-eyebrow">PRIVATE ROOM</p><h2>{room.name}</h2></div><span className="client-status is-active">ACTIVE</span></div><p>{room.description || "Private updates from your admin team."}</p><div className="client-room-card-meta"><span>{room._count.posts} posts</span><span>Access active</span></div><div className="client-room-card-footer"><Link href={`/app/rooms/${room.slug}`}>Open room <ArrowRight size={14} /></Link></div></div></article>)}</div> : <div className="client-empty"><LockKeyhole size={22} /><strong>No room access yet</strong><span>Your administrator will add rooms to your account.</span></div>}
    </section>
  </div>;
}

export function CustomerRoomsPage({ data }: { data: CustomerData }) {
  const activeMembership = data.memberships.some(membershipIsValid);
  const totalUpdates = data.rooms.reduce((total, room) => total + room._count.posts, 0);

  return <div className="client-page client-private-rooms">
    <header className="client-welcome"><div><p className="client-eyebrow">YOUR ROOM ACCESS</p><h1>Private Rooms</h1><p>Your assigned private trading spaces and latest updates.</p></div><DoorOpen size={23} className="client-accent-icon" /></header>
    <section className="client-stat-grid client-private-room-stats" aria-label="Private room overview">
      <article><span className="client-stat-icon"><DoorOpen size={18} /></span><div><small>Assigned rooms</small><strong>{data.rooms.length}</strong></div></article>
      <article><span className="client-stat-icon"><MessageSquareText size={18} /></span><div><small>Room updates</small><strong>{totalUpdates}</strong></div></article>
      <article><span className="client-stat-icon"><ShieldCheck size={18} /></span><div><small>Membership</small><strong>{activeMembership ? "Active" : "Inactive"}</strong></div></article>
    </section>
    {data.rooms.length ? <div className="client-room-list client-private-room-list">{data.rooms.map((room) => <article className="client-room-card client-private-room-card is-authorized" key={room.id}>
      <div className={`client-room-cover${room.coverImage ? "" : " is-placeholder"}`} style={room.coverImage ? { backgroundImage: `linear-gradient(180deg, rgba(3,11,10,.04), rgba(3,11,10,.42)), url("${room.coverImage.replaceAll('"', "%22")}")` } : undefined}>{!room.coverImage && <DoorOpen size={24} />}<span className="dash-room-status is-live">Assigned</span></div>
      <div className="client-room-card-body"><div className="client-room-card-top"><div><p className="client-eyebrow">PRIVATE ROOM</p><h2>{room.name}</h2></div></div><p>{room.description || "Private updates from your admin team."}</p><div className="client-room-card-meta"><span><MessageSquareText size={13} />{room._count.posts} updates</span><span><CalendarDays size={13} />{room.posts[0] ? `Updated ${dateLabel(room.posts[0].createdAt.toISOString())}` : "No updates yet"}</span></div><div className="client-room-card-footer"><Link href={`/app/rooms/${room.slug}`}>Open room <ArrowRight size={14} /></Link></div></div>
    </article>)}</div> : <div className="client-empty client-empty-large"><LockKeyhole size={23} /><strong>No room access yet</strong><span>Your administrator will add rooms to your account.</span></div>}
  </div>;
}

export function CustomerProfilePage({ data }: { data: CustomerData }) {
  const activeMembership = data.memberships.find(membershipIsValid);
  return <div className="client-page"><header className="client-welcome"><div><p className="client-eyebrow">ACCOUNT</p><h1>Profile</h1><p>Your profile and current membership status.</p></div><span className="client-profile-avatar">{data.client.firstName.slice(0, 1).toUpperCase()}</span></header>
    <section className="client-profile-panel"><dl><div><dt>Name</dt><dd>{data.client.name}</dd></div><div><dt>Email</dt><dd>{data.client.email}</dd></div><div><dt>Username</dt><dd>{data.client.username}</dd></div><div><dt>Phone</dt><dd>{data.client.phone}</dd></div><div><dt>Membership</dt><dd>{activeMembership ? `Active through ${dateLabel(activeMembership.expiresAt)}` : "No active membership"}</dd></div></dl></section>
    <section className="client-section"><div className="client-section-heading"><div><p className="client-eyebrow">PROFILE &amp; SECURITY</p><h2>Account details</h2></div></div><VipProfileForm name={data.client.name} phone={data.client.phone} /></section>
  </div>;
}

export function CustomerRoomDetailPage({ room }: { room: CustomerRoomData }) {
  const totalPages = Math.max(1, Math.ceil(room.postsTotal / room.postsPageSize));
  return <div className="client-page">
    <header className="client-welcome"><div><p className="client-eyebrow">PRIVATE ROOM</p><h1>{room.name}</h1><p>{room.description}</p></div><LockKeyhole size={22} /></header>
    <section className="client-room-chat" aria-label={`${room.name} posts`}><header className="client-room-chat-head"><div><span>Room updates</span><small>Read-only</small></div><ShieldCheck size={17} /></header>
      <div className="client-room-chat-feed">{room.posts.length ? room.posts.map((post) => <article className={`client-room-message${post.isPinned ? " is-pinned" : ""}`} key={post.id}>
        <div className="client-room-message-meta"><strong>{post.isPinned ? "Pinned update" : "Admin update"}</strong><time>{dateLabel(post.createdAt)}</time></div>
        {post.body && <div className="client-room-message-body">{post.body}</div>}
        {post.attachments.length > 0 && <div className="client-post-attachments">{post.attachments.map((attachment) => attachment.mimeType.startsWith("image/")
          ? <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer"><img src={attachment.url} alt="Room attachment" loading="lazy" /></a>
          : <audio key={attachment.id} controls preload="metadata" src={attachment.url}>Audio playback is not supported.</audio>)}</div>}
      </article>) : <div className="client-empty client-empty-large"><MessageSquareText size={22} /><strong>No posts yet</strong><span>New updates will appear here.</span></div>}</div>
      {totalPages > 1 && <nav className="client-room-pagination" aria-label="Post pages"><Link aria-disabled={room.postsPage <= 1} href={`/app/rooms/${room.slug}?page=${Math.max(1, room.postsPage - 1)}`}>Previous</Link><span>Page {room.postsPage} of {totalPages}</span><Link aria-disabled={room.postsPage >= totalPages} href={`/app/rooms/${room.slug}?page=${Math.min(totalPages, room.postsPage + 1)}`}>Next</Link></nav>}
      <footer className="client-room-readonly"><LockKeyhole size={15} /><span>Posts in this room are read-only for customers.</span></footer>
    </section>
    <Link className="client-back-link" href="/app/rooms">Back to rooms <ArrowRight size={14} /></Link>
  </div>;
}