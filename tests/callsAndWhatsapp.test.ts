import {beforeEach, describe, expect, it} from 'vitest';
import {
  assertCallStatusTransition,
  cancelCallRequest,
  canTransitionCallStatus,
  completeCallRequest,
  createCallRequest,
  filterCallRequestsByPreset,
  GuideCallEntitlementError,
  isValidHttpsMeetLink,
  markCallConfirming,
  resetCallsMemoryForTest,
  scheduleCallRequest,
} from '../api/calls/service';
import {createTestUnlockOrderAndEntitlement, resetOrdersMemoryForTest} from '../api/orders/service';
import {
  getPushClientConfig,
  resetFcmTokensMemoryForTest,
  saveUserFcmToken,
  verifyJobSecret,
} from '../api/push/service';
import {runWaQueueJob} from '../api/whatsapp/job';
import {
  buildWaMeUrl,
  isCallReminderDue,
  isCheckInDue,
  listWaQueue,
  markWaQueueSent,
  normalizePhoneForWaMe,
  renderWaTemplate,
  resetWaQueueMemoryForTest,
  skipWaQueueItem,
} from '../api/whatsapp/service';
import {
  buildCallIcs,
  formatIstDateTime,
  isJoinCallEnabled,
  isSafeHttpsUrl,
} from '../src/lib/ics';

describe('Step 11 — Guide Call status transitions & service', () => {
  beforeEach(() => {
    resetCallsMemoryForTest();
    resetWaQueueMemoryForTest();
    resetOrdersMemoryForTest();
    resetFcmTokensMemoryForTest();
  });

  it('enforces the exact call status transition matrix', () => {
    expect(canTransitionCallStatus('requested', 'confirming')).toBe(true);
    expect(canTransitionCallStatus('requested', 'scheduled')).toBe(true);
    expect(canTransitionCallStatus('requested', 'cancelled')).toBe(true);
    expect(canTransitionCallStatus('requested', 'completed')).toBe(false);

    expect(canTransitionCallStatus('confirming', 'scheduled')).toBe(true);
    expect(canTransitionCallStatus('confirming', 'cancelled')).toBe(true);
    expect(canTransitionCallStatus('confirming', 'completed')).toBe(false);
    expect(canTransitionCallStatus('confirming', 'requested')).toBe(false);

    expect(canTransitionCallStatus('scheduled', 'completed')).toBe(true);
    expect(canTransitionCallStatus('scheduled', 'cancelled')).toBe(true);
    expect(canTransitionCallStatus('scheduled', 'confirming')).toBe(false);

    expect(canTransitionCallStatus('completed', 'scheduled')).toBe(false);
    expect(canTransitionCallStatus('completed', 'cancelled')).toBe(false);
    expect(canTransitionCallStatus('cancelled', 'scheduled')).toBe(false);

    expect(() => assertCallStatusTransition('requested', 'completed')).toThrow(
      /Invalid call status transition/
    );
  });

  it('requires guideCallIncluded entitlement before creating a call request', async () => {
    await expect(
      createCallRequest({
        uid: 'user_no_call_ent',
        userName: 'Meera',
        userPhone: '+919999999999',
        windows: [
          {date: '2026-12-01', slot: 'Morning'},
          {date: '2026-12-02', slot: 'Evening'},
        ],
        language: 'English',
        question: 'Should I take the transfer?',
      })
    ).rejects.toThrow(GuideCallEntitlementError);
  });

  it('runs requested -> confirming -> scheduled -> completed and auto-enqueues WhatsApp messages', async () => {
    await createTestUnlockOrderAndEntitlement('user_call_1', 'guide_call');

    const created = await createCallRequest({
      uid: 'user_call_1',
      packId: 'pack_abc123',
      userName: 'Ananya',
      userPhone: '+919876543210',
      windows: [
        {date: '2026-12-05', slot: 'Morning'},
        {date: '2026-12-06', slot: 'Evening'},
      ],
      language: 'Hinglish',
      question: 'Should I ask for a role change before March?',
    });
    expect(created.callRequest.status).toBe('requested');

    const confirming = await markCallConfirming(created.callRequest.id);
    expect(confirming.callRequest.status).toBe('confirming');

    // Non-HTTPS meet link must be rejected
    await expect(
      scheduleCallRequest(created.callRequest.id, {
        scheduledAt: '2026-12-05T05:30:00.000Z',
        meetLink: 'http://insecure.example.com/meet',
        guideName: 'Tvisha R.',
      })
    ).rejects.toThrow(/https:\/\//);

    const scheduled = await scheduleCallRequest(created.callRequest.id, {
      scheduledAt: '2026-12-05T05:30:00.000Z', // 11:00 AM IST
      meetLink: 'https://meet.google.com/abc-defg-hij',
      guideName: 'Tvisha R.',
    });
    expect(scheduled.callRequest.status).toBe('scheduled');
    expect(scheduled.callRequest.guideName).toBe('Tvisha R.');

    // WhatsApp call_scheduled message should now be in the pending queue
    const pendingAfterSchedule = await listWaQueue('pending');
    const schedWa = pendingAfterSchedule.find((i) => i.trigger === 'call_scheduled');
    expect(schedWa).toBeDefined();
    expect(schedWa!.waMeUrl).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    expect(schedWa!.messageText).toContain('Tvisha R.');

    // Complete with next step
    const completed = await completeCallRequest(
      created.callRequest.id,
      'Write down your two non-negotiables before Friday’s 1:1.'
    );
    expect(completed.callRequest.status).toBe('completed');
    expect(completed.callRequest.nextStep).toContain('non-negotiables');

    // WhatsApp next_step_saved message should be queued
    const pendingAfterComplete = await listWaQueue('pending');
    const nextStepWa = pendingAfterComplete.find((i) => i.trigger === 'next_step_saved');
    expect(nextStepWa).toBeDefined();
    expect(nextStepWa!.messageText).toContain('non-negotiables');

    // Terminal state cannot be cancelled or rescheduled
    await expect(cancelCallRequest(created.callRequest.id, 'Too late')).rejects.toThrow(
      /Invalid call status transition/
    );
  });

  it('filters calls accurately for needs_scheduling, today, and upcoming in IST', async () => {
    await createTestUnlockOrderAndEntitlement('user_filter_1', 'clarity_pack_call');

    const req1 = await createCallRequest({
      uid: 'user_filter_1',
      userName: 'Rohan',
      userPhone: '+919999999999',
      windows: [
        {date: '2026-12-10', slot: 'Morning'},
        {date: '2026-12-11', slot: 'Afternoon'},
      ],
      language: 'English',
      question: 'Clarifying next role.',
    });

    const req2 = await createCallRequest({
      uid: 'user_filter_1',
      userName: 'Rohan',
      userPhone: '+919999999999',
      windows: [
        {date: '2026-12-10', slot: 'Evening'},
        {date: '2026-12-12', slot: 'Morning'},
      ],
      language: 'English',
      question: 'Follow up.',
    });

    const now = new Date('2026-12-10T06:00:00.000Z'); // 11:30 AM IST on Dec 10
    const schedToday = (
      await scheduleCallRequest(req2.callRequest.id, {
        scheduledAt: '2026-12-10T10:30:00.000Z', // 4:00 PM IST same day
        meetLink: 'https://meet.google.com/xyz-uvwx-yz',
        guideName: 'Tvisha R.',
      })
    ).callRequest;

    const all = [req1.callRequest, schedToday];
    expect(filterCallRequestsByPreset(all, 'needs_scheduling', now).map((c) => c.id)).toEqual([
      req1.callRequest.id,
    ]);
    expect(filterCallRequestsByPreset(all, 'today', now).map((c) => c.id)).toEqual([
      schedToday.id,
    ]);
    expect(filterCallRequestsByPreset(all, 'upcoming', now).map((c) => c.id)).toEqual([
      schedToday.id,
    ]);
  });

  it('validates HTTPS meet links strictly', () => {
    expect(isValidHttpsMeetLink('https://meet.google.com/abc-defg-hij')).toBe(true);
    expect(isValidHttpsMeetLink('http://meet.google.com/abc')).toBe(false);
    expect(isValidHttpsMeetLink('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpsUrl('https://meet.google.com/abc')).toBe(true);
    expect(isSafeHttpsUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('Calendar (.ics) & 10-minute-before Join Call window', () => {
  it('enables Join call strictly from 10 minutes before scheduledAt up to 60 minutes after', () => {
    const scheduledAt = '2026-12-05T10:00:00.000Z';
    const schedMs = Date.parse(scheduledAt);

    expect(isJoinCallEnabled(scheduledAt, schedMs - 11 * 60 * 1000)).toBe(false);
    expect(isJoinCallEnabled(scheduledAt, schedMs - 10 * 60 * 1000)).toBe(true);
    expect(isJoinCallEnabled(scheduledAt, schedMs)).toBe(true);
    expect(isJoinCallEnabled(scheduledAt, schedMs + 30 * 60 * 1000)).toBe(true);
    expect(isJoinCallEnabled(scheduledAt, schedMs + 60 * 60 * 1000)).toBe(true);
    expect(isJoinCallEnabled(scheduledAt, schedMs + 61 * 60 * 1000)).toBe(false);
  });

  it('generates valid VCALENDAR .ics content and IST formatted timestamps', () => {
    const ics = buildCallIcs({
      id: 'call_test_1',
      title: 'Divtara Guide Call with Tvisha R.',
      description: '20-minute private call.',
      location: 'https://meet.google.com/abc-defg-hij',
      startIso: '2026-12-05T05:30:00.000Z',
      durationMinutes: 20,
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20261205T053000Z');
    expect(ics).toContain('DTEND:20261205T055000Z');
    expect(ics).toContain('SUMMARY:Divtara Guide Call with Tvisha R.');
    expect(ics).toContain('END:VCALENDAR');

    const istLabel = formatIstDateTime('2026-12-05T05:30:00.000Z');
    expect(istLabel).toContain('IST');
    expect(istLabel).toMatch(/11:00\s*am/i);
  });
});

describe('WhatsApp wa.me link builder, normalization, & reminder/check-in timing', () => {
  beforeEach(() => {
    resetCallsMemoryForTest();
    resetWaQueueMemoryForTest();
    resetOrdersMemoryForTest();
  });

  it('normalizes Indian and international phone numbers properly for wa.me', () => {
    expect(normalizePhoneForWaMe('9876543210')).toBe('919876543210');
    expect(normalizePhoneForWaMe('09876543210')).toBe('919876543210');
    expect(normalizePhoneForWaMe('+91 99999-99999')).toBe('919999999999');
    expect(normalizePhoneForWaMe('+1 (415) 555-0199')).toBe('14155550199');
    expect(normalizePhoneForWaMe('')).toBe('');
  });

  it('builds properly URL-encoded wa.me links', () => {
    const url = buildWaMeUrl('+91 98765 43210', 'Hi Ananya, your plan is ready! https://divtara.app');
    expect(url).toBe(
      'https://wa.me/919876543210?text=Hi%20Ananya%2C%20your%20plan%20is%20ready!%20https%3A%2F%2Fdivtara.app'
    );
  });

  it('renders WhatsApp templates cleanly', () => {
    const out = renderWaTemplate('Hi {{name}}, call with {{guideName}} at {{scheduledIst}}.', {
      name: 'Priya',
      guideName: 'Tvisha',
      scheduledIst: 'Sat, 5 Dec · 11:00 AM',
    });
    expect(out).toBe('Hi Priya, call with Tvisha at Sat, 5 Dec · 11:00 AM.');
  });

  it('detects 2-hour call reminder window accurately', () => {
    const scheduledAt = '2026-12-05T10:00:00.000Z';
    expect(isCallReminderDue(scheduledAt, new Date('2026-12-05T07:55:00.000Z'))).toBe(false); // 2h05m before
    expect(isCallReminderDue(scheduledAt, new Date('2026-12-05T08:00:00.000Z'))).toBe(true); // exactly 2h before
    expect(isCallReminderDue(scheduledAt, new Date('2026-12-05T08:30:00.000Z'))).toBe(true); // 1h30m before
    expect(isCallReminderDue(scheduledAt, new Date('2026-12-05T10:00:00.000Z'))).toBe(false); // at start
    expect(isCallReminderDue(scheduledAt, new Date('2026-12-05T10:30:00.000Z'))).toBe(false); // past start
  });

  it('detects Day 7 and Day 30 check-in timing accurately in IST', () => {
    const releasedAt = '2026-11-01T04:00:00.000Z'; // 9:30 AM IST on Nov 1
    expect(isCheckInDue(releasedAt, 7, new Date('2026-11-07T04:00:00.000Z'))).toBe(false); // day 6
    expect(isCheckInDue(releasedAt, 7, new Date('2026-11-08T04:00:00.000Z'))).toBe(true); // day 7
    expect(isCheckInDue(releasedAt, 30, new Date('2026-11-30T04:00:00.000Z'))).toBe(false); // day 29
    expect(isCheckInDue(releasedAt, 30, new Date('2026-12-01T04:00:00.000Z'))).toBe(true); // day 30
  });

  it('runs the WA queue job idempotently for 2h call reminders and supports markSent/skip', async () => {
    await createTestUnlockOrderAndEntitlement('user_rem_1', 'guide_call');
    const created = await createCallRequest({
      uid: 'user_rem_1',
      userName: 'Kabir',
      userPhone: '+919111122222',
      windows: [
        {date: '2026-12-05', slot: 'Evening'},
        {date: '2026-12-06', slot: 'Morning'},
      ],
      language: 'English',
      question: 'Timing for switching teams.',
    });

    await scheduleCallRequest(created.callRequest.id, {
      scheduledAt: '2026-12-05T10:00:00.000Z',
      meetLink: 'https://meet.google.com/rem-test-123',
      guideName: 'Tvisha R.',
    });

    // 3 hours before -> should NOT enqueue reminder yet
    const earlyRun = await runWaQueueJob(new Date('2026-12-05T07:00:00.000Z'));
    expect(earlyRun.enqueuedCallReminders).toBe(0);

    // 1h 45m before -> should enqueue 1 reminder
    const dueRun = await runWaQueueJob(new Date('2026-12-05T08:15:00.000Z'));
    expect(dueRun.enqueuedCallReminders).toBe(1);

    // Running again 15 min later must be idempotent (0 new reminders)
    const repeatRun = await runWaQueueJob(new Date('2026-12-05T08:30:00.000Z'));
    expect(repeatRun.enqueuedCallReminders).toBe(0);

    // Mark sent and skip transitions
    const pending = await listWaQueue('pending');
    const reminderItem = pending.find((i) => i.trigger === 'call_reminder');
    const schedItem = pending.find((i) => i.trigger === 'call_scheduled');
    expect(reminderItem).toBeDefined();
    expect(schedItem).toBeDefined();

    const sentRes = await markWaQueueSent(reminderItem!.id, 'guide_uid_1');
    expect(sentRes.item.status).toBe('sent');
    expect(sentRes.item.sentBy).toBe('guide_uid_1');
    expect(sentRes.item.sentAt).toBeTruthy();

    const skipRes = await skipWaQueueItem(schedItem!.id, 'guide_uid_1');
    expect(skipRes.item.status).toBe('skipped');
    expect(skipRes.item.skippedBy).toBe('guide_uid_1');
  });
});

describe('Push job secret & VAPID config', () => {
  beforeEach(() => {
    resetFcmTokensMemoryForTest();
  });

  it('verifies X-Job-Secret strictly and rejects missing/wrong/unconfigured secrets', () => {
    const unconfigured = verifyJobSecret('anything', '');
    expect(unconfigured.ok).toBe(false);
    if (!unconfigured.ok) expect(unconfigured.statusCode).toBe(503);

    const missing = verifyJobSecret(undefined, 'super-secret-job-key');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.statusCode).toBe(401);

    const wrong = verifyJobSecret('wrong-secret', 'super-secret-job-key');
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.statusCode).toBe(401);

    const valid = verifyJobSecret('super-secret-job-key', 'super-secret-job-key');
    expect(valid.ok).toBe(true);
  });

  it('hides push opt-in silently when FCM_VAPID_KEY is missing and enables when set', () => {
    expect(getPushClientConfig('')).toEqual({enabled: false, vapidKey: null});
    expect(getPushClientConfig(undefined)).toEqual({enabled: false, vapidKey: null});
    expect(getPushClientConfig('BEl62iUYgUivxIkv69yViEuiBIa')).toEqual({
      enabled: true,
      vapidKey: 'BEl62iUYgUivxIkv69yViEuiBIa',
    });
  });

  it('stores and validates FCM registration tokens per user', async () => {
    await expect(saveUserFcmToken('u1', 'short')).rejects.toThrow(/Invalid FCM/);

    const saved = await saveUserFcmToken(
      'u1',
      'fcm_token_example_1234567890_abcdefghijk',
      'Chrome/120'
    );
    expect(saved.record.uid).toBe('u1');
    expect(saved.record.id).toHaveLength(32);
  });
});
