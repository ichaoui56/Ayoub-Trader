"use server";

export async function getCustomerNotificationsPage(_query: string, _offset: number) {
  return {
    notifications: [] as {
      id: string;
      title: string;
      message: string;
      titleFr: string | null;
      titleAr: string | null;
      messageFr: string | null;
      messageAr: string | null;
      kind: string;
      roomSlug: string | null;
      createdAt: string;
      readAt: string | null;
    }[],
    nextOffset: 0,
    hasMore: false,
  };
}

export async function markVipNotificationRead(_id: string) {}