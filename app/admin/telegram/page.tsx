import { prisma } from "@/lib/db";
import { requirePageAccess } from "@/lib/permissions";

import { TelegramSupportInbox, type Conversation } from "./telegram-support-inbox";

export const metadata = { title: "Telegram support" };

export default async function TelegramSupportPage() {
  const access = await requirePageAccess("telegram");
  const threads = await prisma.telegramSupportThread.findMany({
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          phone: true,
          telegramChatId: true,
          telegramDisplayName: true,
          createdAt: true,
          _count: { select: { bookings: true } },
          bookings: {
            take: 3,
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              reference: true,
              status: true,
              paymentStatus: true,
              totalPrice: true,
              tour: { select: { title: true } },
              tourDate: { select: { startDate: true } },
            },
          },
        },
      },
      // Newest 200 per thread (reversed below), so long chats show their latest messages.
      messages: { orderBy: { createdAt: "desc" }, take: 200 },
    },
    orderBy: { updatedAt: "desc" },
  });

  // One conversation per customer, like a messenger: all of their support threads in one timeline.
  const byUser = new Map<string, Conversation>();
  for (const thread of threads) {
    const { user } = thread;
    let conversation = byUser.get(user.id);
    if (!conversation) {
      conversation = {
        id: user.id,
        threadId: thread.id, // threads are newest first, so this is the current one
        status: thread.status,
        name: user.name?.trim() || user.email,
        email: user.email,
        image: user.image,
        phone: user.phone,
        telegramName: user.telegramDisplayName,
        connected: Boolean(user.telegramChatId),
        joinedAt: user.createdAt.toISOString(),
        bookingCount: user._count.bookings,
        bookings: user.bookings.map((booking) => ({
          id: booking.id,
          reference: booking.reference,
          tour: booking.tour.title,
          status: booking.status,
          paymentStatus: booking.paymentStatus,
          total: booking.totalPrice,
          startDate: booking.tourDate.startDate.toISOString(),
        })),
        messages: [],
        resolvedThreadIds: [],
        lastAt: thread.updatedAt.toISOString(),
      };
      byUser.set(user.id, conversation);
    }
    if (thread.status === "RESOLVED") conversation.resolvedThreadIds.push(thread.id);
    for (const message of thread.messages) {
      conversation.messages.push({
        id: message.id,
        threadId: thread.id,
        sender: message.sender,
        kind: message.kind,
        content: message.content,
        mediaUrl: message.telegramFileId ? `/api/admin/telegram/media/${message.id}` : null,
        duration: message.mediaDuration,
        width: message.mediaWidth,
        height: message.mediaHeight,
        createdAt: message.createdAt.toISOString(),
        delivered: message.telegramDelivered,
      });
    }
  }

  const conversations = Array.from(byUser.values()).map((conversation) => ({
    ...conversation,
    messages: conversation.messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  }));

  return (
    <TelegramSupportInbox conversations={conversations} canReply={access.permissions.telegram.edit} />
  );
}
