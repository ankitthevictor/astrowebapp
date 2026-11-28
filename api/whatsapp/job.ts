import {getAllCallRequestsRaw} from '../calls/service.ts';
import {listPacksForReview} from '../packs/service.ts';
import {
  enqueueWaMessage,
  formatIstDateTimeServer,
  isCallReminderDue,
  isCheckInDue,
} from './service.ts';

export interface WaQueueJobSummary {
  checkedCalls: number;
  enqueuedCallReminders: number;
  checkedReleasedPacks: number;
  enqueuedDay7CheckIns: number;
  enqueuedDay30CheckIns: number;
  ranAt: string;
}

/**
 * Scheduled job (POST /api/jobs/wa-queue) that idempotently creates WhatsApp ops queue items for:
 *  - Call reminders (2 hours before scheduledAt)
 *  - Day 7 check-ins after Clarity Pack release
 *  - Day 30 check-ins after Clarity Pack release
 */
export async function runWaQueueJob(now: Date = new Date()): Promise<WaQueueJobSummary> {
  const [allCalls, releasedPacks] = await Promise.all([
    getAllCallRequestsRaw(),
    listPacksForReview('released'),
  ]);

  let enqueuedCallReminders = 0;
  const scheduledCalls = allCalls.filter(
    (c) => c.status === 'scheduled' && Boolean(c.scheduledAt)
  );

  for (const call of scheduledCalls) {
    if (!call.scheduledAt) continue;
    if (!isCallReminderDue(call.scheduledAt, now)) continue;
    const res = await enqueueWaMessage({
      dedupeKey: `call_reminder:${call.id}:${call.scheduledAt}`,
      trigger: 'call_reminder',
      uid: call.uid,
      refId: call.id,
      recipientName: call.userName,
      recipientPhone: call.userPhone,
      vars: {
        guideName: call.guideName ?? 'your Divtara guide',
        scheduledIst: formatIstDateTimeServer(call.scheduledAt),
      },
    });
    if (res.created) enqueuedCallReminders++;
  }

  let enqueuedDay7CheckIns = 0;
  let enqueuedDay30CheckIns = 0;

  for (const pack of releasedPacks) {
    if (!pack.releasedAt) continue;

    if (isCheckInDue(pack.releasedAt, 7, now)) {
      const res7 = await enqueueWaMessage({
        dedupeKey: `checkin_day_7:${pack.id}`,
        trigger: 'checkin_day_7',
        uid: pack.uid,
        refId: pack.id,
        recipientName: pack.userName,
        recipientPhone: pack.userPhone,
      });
      if (res7.created) enqueuedDay7CheckIns++;
    }

    if (isCheckInDue(pack.releasedAt, 30, now)) {
      const res30 = await enqueueWaMessage({
        dedupeKey: `checkin_day_30:${pack.id}`,
        trigger: 'checkin_day_30',
        uid: pack.uid,
        refId: pack.id,
        recipientName: pack.userName,
        recipientPhone: pack.userPhone,
      });
      if (res30.created) enqueuedDay30CheckIns++;
    }
  }

  return {
    checkedCalls: scheduledCalls.length,
    enqueuedCallReminders,
    checkedReleasedPacks: releasedPacks.length,
    enqueuedDay7CheckIns,
    enqueuedDay30CheckIns,
    ranAt: now.toISOString(),
  };
}
