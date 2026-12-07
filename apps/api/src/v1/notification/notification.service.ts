/**
 * @file Notification service for managing user in-app notifications,
 * pagination, unread badge counts, and read status updates.
 */
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../shared/errors/http.errors";

/**
 * Retrieves paginated notifications for an authenticated user.
 *
 * @param {string} userId
 * @param {number} [page=1]
 * @param {number} [limit=20]
 * @param {boolean} [unreadOnly=false]
 * @returns {Promise<object>} Paginated notification list with metadata and unread count.
 */
export async function getUserNotifications(
  userId: string,
  page = 1,
  limit = 20,
  unreadOnly = false,
) {
  const skip = (page - 1) * limit;
  const where = { userId, ...(unreadOnly ? { readAt: null } : {}) };

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return {
    data: items,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      unreadCount,
    },
  };
}

/**
 * Gets the count of unread notifications for a user.
 *
 * @param {string} userId
 * @returns {Promise<{ unreadCount: number }>}
 */
export async function getUnreadCount(userId: string) {
  const count = await prisma.notification.count({
    where: { userId, readAt: null },
  });
  return { unreadCount: count };
}

/**
 * Marks a specific notification as read.
 *
 * @param {string} userId
 * @param {string} notificationId
 * @returns {Promise<object>} The updated notification record.
 */
export async function markAsRead(userId: string, notificationId: string) {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!notification || notification.userId !== userId) {
    throw HttpError.notFound("Notification not found.");
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: { readAt: new Date() },
  });
}

/**
 * Marks all unread notifications for a user as read.
 *
 * @param {string} userId
 * @returns {Promise<{ success: boolean }>}
 */
export async function markAllAsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { success: true };
}
