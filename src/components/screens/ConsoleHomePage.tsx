import React from 'react';
import {ConsoleLayout} from '../console/ConsoleLayout';

export const ConsoleHomePage: React.FC = () => {
  return (
    <ConsoleLayout
      activeNav="home"
      title="Operations Console"
      subtitle="Live queues, client records, safety checks, and daily IST metrics."
    >
      {({counts, refreshCounts}) => (
        <div className="space-y-8">
          {/* Action Queues */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#786E62]">
                Needs attention
              </h2>
              <button
                type="button"
                onClick={() => void refreshCounts()}
                className="text-xs font-medium text-[#8A5F24] hover:underline"
              >
                Refresh counts
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <a
                href="/console/review"
                className="bg-white border border-[#E5DCCB] hover:border-[#B47B34] rounded-2xl p-5 transition-colors block"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-[#5A5248]">Review queue</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                      counts.inReviewPacks > 0
                        ? 'bg-[#B47B34] text-white'
                        : 'bg-[#F0EAE0] text-[#6B6258]'
                    }`}
                  >
                    {counts.inReviewPacks} in review
                  </span>
                </div>
                <p className="text-3xl font-semibold tabular-nums text-[#1B1917]">
                  {counts.inReviewPacks}
                </p>
                <p className="text-xs text-[#786E62] mt-1">
                  Clarity Packs waiting for guide approval or edits
                </p>
              </a>

              <a
                href="/console/calls"
                className="bg-white border border-[#E5DCCB] hover:border-[#B47B34] rounded-2xl p-5 transition-colors block"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-[#5A5248]">Calls</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                      counts.callsNeedingScheduling > 0
                        ? 'bg-[#B47B34] text-white'
                        : 'bg-[#F0EAE0] text-[#6B6258]'
                    }`}
                  >
                    {counts.callsNeedingScheduling} to schedule
                  </span>
                </div>
                <p className="text-3xl font-semibold tabular-nums text-[#1B1917]">
                  {counts.callsNeedingScheduling}
                </p>
                <p className="text-xs text-[#786E62] mt-1">
                  Guide call requests needing a confirmed IST time & Meet link
                </p>
              </a>

              <a
                href="/console/whatsapp"
                className="bg-white border border-[#E5DCCB] hover:border-[#B47B34] rounded-2xl p-5 transition-colors block"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-[#5A5248]">WhatsApp to send</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums ${
                      counts.pendingWhatsapp > 0
                        ? 'bg-[#B47B34] text-white'
                        : 'bg-[#F0EAE0] text-[#6B6258]'
                    }`}
                  >
                    {counts.pendingWhatsapp} pending
                  </span>
                </div>
                <p className="text-3xl font-semibold tabular-nums text-[#1B1917]">
                  {counts.pendingWhatsapp}
                </p>
                <p className="text-xs text-[#786E62] mt-1">
                  Queued member updates ready for manual WhatsApp send
                </p>
              </a>
            </div>
          </section>

          {/* Tools & Operations */}
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#786E62] mb-3">
              Tools & workspace
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a
                href="/console/clients"
                className="bg-white border border-[#E5DCCB] hover:border-[#1B1917] rounded-2xl p-5 transition-colors block"
              >
                <h3 className="text-base font-semibold text-[#1B1917]">Clients</h3>
                <p className="text-xs text-[#6B6258] mt-1">
                  Search members by name or phone, view packs, calls, asks, moods, orders, private guide notes, and refund requests.
                </p>
              </a>

              <a
                href="/console/safety"
                className="bg-white border border-[#E5DCCB] hover:border-[#1B1917] rounded-2xl p-5 transition-colors block"
              >
                <h3 className="text-base font-semibold text-[#1B1917]">Safety lab</h3>
                <p className="text-xs text-[#6B6258] mt-1">
                  Run the fixed 30-case suite against the real Ask classifier and safety scanner (zero paid LLM calls).
                </p>
              </a>

              <a
                href="/console/dashboard"
                className="bg-white border border-[#E5DCCB] hover:border-[#1B1917] rounded-2xl p-5 transition-colors block"
              >
                <h3 className="text-base font-semibold text-[#1B1917]">Dashboard</h3>
                <p className="text-xs text-[#6B6258] mt-1">
                  IST Today &amp; Last 7 Days metrics across signups, summaries, streaks, asks, test unlocks, reviews, calls, and fit feedback.
                </p>
              </a>

              <a
                href="/admin/content"
                className="bg-white border border-[#E5DCCB] hover:border-[#1B1917] rounded-2xl p-5 transition-colors block"
              >
                <h3 className="text-base font-semibold text-[#1B1917]">Content store</h3>
                <p className="text-xs text-[#6B6258] mt-1">
                  Edit playbooks, daily notes, fit lines, ratings rules, Ask chips, reflection cards, and WhatsApp templates.
                </p>
              </a>
            </div>
          </section>
        </div>
      )}
    </ConsoleLayout>
  );
};
