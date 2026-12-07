/**
 * @file Automated scheduled background job checking for uncollected SIVs,
 * sending reminders to requesters and escalating to Department Heads & Stores Supervisors.
 */
import { prisma } from "../../../lib/prisma";
/**
 * Runs collection reminder and escalation checks. Safe to run periodically (idempotent).
 */
export async function runCollectionEscalationJob(): Promise<void> {
  // 1. Fetch system settings for reminder and escalation days
  const settings = await prisma.systemSetting.findMany({
    where: {
      key: { in: ["collection_reminder_days", "collection_escalation_days"] },
    },
  });

  const reminderDays = Number(
    (settings.find((s) => s.key === "collection_reminder_days")
      ?.value as any) ?? 1,
  );
  const escalationDays = Number(
    (settings.find((s) => s.key === "collection_escalation_days")
      ?.value as any) ?? 3,
  );

  const now = Date.now();
  const reminderThreshold = new Date(now - reminderDays * 24 * 60 * 60 * 1000);
  const escalationThreshold = new Date(
    now - escalationDays * 24 * 60 * 60 * 1000,
  );

  // 2. Fetch SIVs awaiting collection
  const pendingSivs = await prisma.siv.findMany({
    where: {
      status: "ISSUED_AWAITING_COLLECTION",
      issuedAt: { not: null },
    },
    include: {
      requisition: {
        select: {
          id: true,
          requisitionNumber: true,
          requestedById: true,
          department: { select: { headId: true } },
          stationId: true,
        },
      },
    },
  });

  for (const siv of pendingSivs) {
    if (!siv.issuedAt) continue;
    const issuedTime = new Date(siv.issuedAt).getTime();

    // Check Escalation first
    if (issuedTime <= escalationThreshold.getTime()) {
      // Check if escalation notification already sent recently (avoid duplicate spam)
      const existingEscalation = await prisma.notification.findFirst({
        where: {
          recordId: siv.requisition.id,
          type: "COLLECTION_ESCALATED",
        },
      });

      if (!existingEscalation) {
        const recipients = [siv.requisition.requestedById];
        if (siv.requisition.department.headId) {
          recipients.push(siv.requisition.department.headId);
        }

        // Include store supervisors at station
        const supervisors = await prisma.user.findMany({
          where: {
            stationId: siv.stationId,
            userRoles: {
              some: { status: "ACTIVE", role: { code: "SENIOR_STORE_KEEPER" } },
            },
          },
          select: { id: true },
        });

        const allRecipientIds = Array.from(
          new Set([...recipients, ...supervisors.map((s) => s.id)]),
        );

        await prisma.notification.createMany({
          data: allRecipientIds.map((userId) => ({
            userId,
            type: "COLLECTION_ESCALATED",
            title: "Overdue Collection Escalation",
            body: `SIV for requisition ${siv.requisition.requisitionNumber} remains uncollected after ${escalationDays} days.`,
            linkPath: `/requisitions/${siv.requisition.id}`,
            recordType: "Requisition",
            recordId: siv.requisition.id,
          })),
        });
      }
    } else if (issuedTime <= reminderThreshold.getTime()) {
      // Check Reminder
      const existingReminder = await prisma.notification.findFirst({
        where: {
          recordId: siv.requisition.id,
          type: "COLLECTION_REMINDER",
        },
      });

      if (!existingReminder) {
        await prisma.notification.create({
          data: {
            userId: siv.requisition.requestedById,
            type: "COLLECTION_REMINDER",
            title: "Collection Reminder",
            body: `Please remember to collect your items for requisition ${siv.requisition.requisitionNumber} and confirm receipt.`,
            linkPath: `/department/requisitions/${siv.requisition.id}`,
            recordType: "Requisition",
            recordId: siv.requisition.id,
          },
        });
      }
    }
  }
}
