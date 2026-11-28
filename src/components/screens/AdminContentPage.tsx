import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {api, type AdminContentStatusResponse} from '../../lib/api';
import {auth} from '../../lib/firebase';
import {
  CONTENT_COLLECTIONS,
  type AnyContentRow,
  type ContentCollectionName,
  type ContentStatus,
  type ContextQuestionOption,
} from '../../types/content';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';
const SITUATION_OPTIONS = ['career', 'love', 'money', 'family', 'decision', 'stuck'] as const;
const RATING_AREAS = ['career', 'love', 'money', 'energy'] as const;
const RANGE_OPTIONS = ['today', 'week', 'month'] as const;
const ARCANA_OPTIONS = ['major', 'wands', 'cups', 'swords', 'pentacles'] as const;
const WA_TRIGGER_OPTIONS = [
  'plan_released',
  'call_scheduled',
  'call_reminder',
  'next_step_saved',
  'checkin_day_7',
  'checkin_day_30',
] as const;

interface FieldSpec {
  name: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'select' | 'options_list';
  required?: boolean;
  options?: readonly string[];
  placeholder?: string;
}

const COLLECTION_META: Record<
  ContentCollectionName,
  {title: string; columns: {key: string; label: string}[]; fields: FieldSpec[]}
> = {
  situations: {
    title: 'Situations',
    columns: [
      {key: 'key', label: 'Key'},
      {key: 'label', label: 'Label'},
      {key: 'headline_default', label: 'Default headline'},
      {key: 'coach_type', label: 'Coach'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'career'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'key', label: 'Situation Key', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'label', label: 'Label', kind: 'text', required: true},
      {name: 'icon', label: 'Icon key', kind: 'text', required: true, placeholder: 'briefcase'},
      {name: 'headline_default', label: 'Default headline (fallback)', kind: 'textarea', required: true},
      {name: 'win', label: 'Window heading', kind: 'text', required: true},
      {name: 'decision_question', label: 'Decision question', kind: 'text', required: true},
      {name: 'call_note', label: 'Guide call note', kind: 'textarea', required: true},
      {name: 'lean_left', label: 'Lean left', kind: 'text', required: true},
      {name: 'lean_right', label: 'Lean right', kind: 'text', required: true},
      {name: 'coach_type', label: 'Coach type', kind: 'text', required: true},
      {name: 'practice', label: 'Practice label', kind: 'text', required: true},
      {name: 'sort_order', label: 'Sort order', kind: 'number', required: true},
    ],
  },
  context_questions: {
    title: 'Context Questions',
    columns: [
      {key: 'situation', label: 'Situation'},
      {key: 'question_index', label: 'Q#'},
      {key: 'label', label: 'Question'},
      {key: 'optionsSummary', label: 'Options'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'career_q0'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'situation', label: 'Situation', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'question_index', label: 'Question index (0-2)', kind: 'number', required: true},
      {name: 'label', label: 'Question label', kind: 'text', required: true},
      {name: 'default_option', label: 'Default option index', kind: 'number', required: true},
      {name: 'options', label: 'Options (Label | Chip, one per line)', kind: 'options_list', required: true},
    ],
  },
  playbooks: {
    title: 'Playbooks',
    columns: [
      {key: 'situation', label: 'Situation'},
      {key: 'stage', label: 'Stage'},
      {key: 'step_1', label: 'Step 1'},
      {key: 'coach_type', label: 'Coach'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'pb_career_employed'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'situation', label: 'Situation', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'stage', label: 'Stage / Status', kind: 'text', required: true, placeholder: 'Employed'},
      {name: 'step_1', label: 'Step 1', kind: 'textarea', required: true},
      {name: 'due_1', label: 'Due 1', kind: 'text', required: true, placeholder: 'By Day 7'},
      {name: 'step_2', label: 'Step 2', kind: 'textarea', required: true},
      {name: 'due_2', label: 'Due 2', kind: 'text', required: true, placeholder: 'Weeks 2 to 4'},
      {name: 'step_3', label: 'Step 3', kind: 'textarea', required: true},
      {name: 'due_3', label: 'Due 3', kind: 'text', required: true, placeholder: 'By Day 45'},
      {name: 'coach_type', label: 'Coach type', kind: 'text', required: true},
      {name: 'practice', label: 'Practice', kind: 'text', required: true},
    ],
  },
  daily_notes: {
    title: 'Daily Notes',
    columns: [
      {key: 'situation', label: 'Situation'},
      {key: 'line', label: 'Headline'},
      {key: 'action', label: 'Action'},
      {key: 'good_hour_label', label: 'Good hour'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'dn_career_16'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'situation', label: 'Situation', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'line', label: 'Headline', kind: 'text', required: true},
      {name: 'insight', label: 'Insight', kind: 'textarea', required: true},
      {name: 'action', label: 'Action', kind: 'textarea', required: true},
      {name: 'low_energy_action', label: 'Low-energy action', kind: 'textarea', required: true},
      {name: 'good_hour_label', label: 'Good hour label', kind: 'text', required: true},
      {name: 'hour_window', label: 'Hour window (optional)', kind: 'text', placeholder: '10:30 – 11:45 AM'},
    ],
  },
  ratings_rules: {
    title: 'Ratings Rules',
    columns: [
      {key: 'area', label: 'Area'},
      {key: 'range', label: 'Range'},
      {key: 'transit_condition', label: 'Transit condition'},
      {key: 'rating', label: 'Rating (1-5)'},
      {key: 'line', label: 'Line'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'rr_career_custom'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'area', label: 'Area', kind: 'select', required: true, options: RATING_AREAS},
      {name: 'range', label: 'Range', kind: 'select', options: RANGE_OPTIONS},
      {name: 'transit_condition', label: 'Transit condition', kind: 'text', required: true, placeholder: 'default_today'},
      {name: 'rating', label: 'Rating (1–5)', kind: 'number', required: true},
      {name: 'line', label: 'Line', kind: 'text', required: true},
    ],
  },
  tarot: {
    title: 'Tarot (78)',
    columns: [
      {key: 'card', label: 'Card'},
      {key: 'arcana', label: 'Arcana'},
      {key: 'reflection', label: 'Reflection question'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'tarot_custom_1'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'card', label: 'Card name', kind: 'text', required: true},
      {name: 'arcana', label: 'Arcana', kind: 'select', options: ARCANA_OPTIONS},
      {name: 'number', label: 'Number (0-77)', kind: 'number'},
      {name: 'reflection', label: 'One-line reflection question', kind: 'textarea', required: true},
    ],
  },
  ask_chips: {
    title: 'Ask Chips',
    columns: [
      {key: 'situation', label: 'Situation'},
      {key: 'sort_order', label: 'Order'},
      {key: 'question', label: 'Starter question'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'ask_career_4'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'situation', label: 'Situation', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'question', label: 'Starter question', kind: 'text', required: true},
      {name: 'sort_order', label: 'Sort order', kind: 'number', required: true},
    ],
  },
  fit_lines: {
    title: 'Fit Lines',
    columns: [
      {key: 'situation', label: 'Situation'},
      {key: 'user_status', label: 'User status'},
      {key: 'sub_status', label: 'Sub-status'},
      {key: 'line', label: 'Fit check line'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'fit_career_employed'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'situation', label: 'Situation', kind: 'select', required: true, options: SITUATION_OPTIONS},
      {name: 'user_status', label: 'User status', kind: 'text', required: true, placeholder: 'Employed'},
      {name: 'sub_status', label: 'Sub-status (optional)', kind: 'text', placeholder: 'Offer in hand'},
      {name: 'line', label: 'Line', kind: 'textarea', required: true},
    ],
  },
  waTemplates: {
    title: 'WhatsApp Templates',
    columns: [
      {key: 'trigger', label: 'Trigger'},
      {key: 'label', label: 'Label'},
      {key: 'body', label: 'Template body'},
    ],
    fields: [
      {name: 'id', label: 'ID', kind: 'text', required: true, placeholder: 'wa_plan_released'},
      {name: 'status', label: 'Status', kind: 'select', required: true, options: ['DRAFT', 'ACTIVE', 'INACTIVE']},
      {name: 'trigger', label: 'Trigger', kind: 'select', required: true, options: WA_TRIGGER_OPTIONS},
      {name: 'label', label: 'Label', kind: 'text', required: true, placeholder: 'Plan released'},
      {
        name: 'body',
        label: 'Message template (supports {{name}}, {{appUrl}}, {{scheduledIst}}, {{guideName}}, {{nextStep}})',
        kind: 'textarea',
        required: true,
      },
    ],
  },
};

function makeEmptyRow(collection: ContentCollectionName): Record<string, unknown> {
  const slug = `${collection.slice(0, 4)}_${Date.now().toString(36)}`;
  switch (collection) {
    case 'situations':
      return {
        id: slug,
        status: 'DRAFT',
        key: 'career',
        label: '',
        icon: 'briefcase',
        headline_default: '',
        win: '',
        decision_question: '',
        call_note: '',
        lean_left: '',
        lean_right: '',
        coach_type: '',
        practice: '',
        sort_order: 10,
      };
    case 'context_questions':
      return {
        id: slug,
        status: 'DRAFT',
        situation: 'career',
        question_index: 0,
        label: '',
        default_option: 0,
        options: [
          {label: 'Option A', chip: 'Option A'},
          {label: 'Option B', chip: 'Option B'},
        ],
      };
    case 'playbooks':
      return {
        id: slug,
        status: 'DRAFT',
        situation: 'career',
        stage: '',
        step_1: '',
        due_1: 'By Day 7',
        step_2: '',
        due_2: 'Weeks 2 to 4',
        step_3: '',
        due_3: 'By Day 45',
        coach_type: 'career coach',
        practice: '',
      };
    case 'daily_notes':
      return {
        id: slug,
        status: 'DRAFT',
        situation: 'career',
        line: '',
        insight: '',
        action: '',
        low_energy_action: '',
        good_hour_label: '',
        hour_window: '10:30 – 11:45 AM',
      };
    case 'ratings_rules':
      return {
        id: slug,
        status: 'DRAFT',
        area: 'career',
        range: 'today',
        transit_condition: 'default_today',
        rating: 3,
        line: '',
      };
    case 'tarot':
      return {
        id: slug,
        status: 'DRAFT',
        card: '',
        arcana: 'major',
        number: 0,
        reflection: '',
      };
    case 'ask_chips':
      return {
        id: slug,
        status: 'DRAFT',
        situation: 'career',
        question: '',
        sort_order: 3,
      };
    case 'fit_lines':
      return {
        id: slug,
        status: 'DRAFT',
        situation: 'career',
        user_status: '',
        sub_status: '',
        line: '',
      };
    case 'waTemplates':
      return {
        id: slug,
        status: 'DRAFT',
        trigger: 'plan_released',
        label: '',
        body: 'Hi {{name}}, your update is ready in Divtara: {{appUrl}}',
      };
  }
}

function serializeOptionsList(options: unknown): string {
  if (!Array.isArray(options)) return '';
  return (options as ContextQuestionOption[])
    .map((o) => (o.chip && o.chip !== o.label ? `${o.label} | ${o.chip}` : o.label))
    .join('\n');
}

function parseOptionsList(text: string): ContextQuestionOption[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [labelPart, chipPart] = line.split('|').map((s) => s.trim());
      return {label: labelPart, chip: chipPart || labelPart};
    });
}

export const AdminContentPage: React.FC = () => {
  const isDevPreview = import.meta.env.DEV;
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [statusInfo, setStatusInfo] = useState<AdminContentStatusResponse | null>(null);
  const [activeCollection, setActiveCollection] = useState<ContentCollectionName>(() => {
    if (typeof window !== 'undefined') {
      const col = new URLSearchParams(window.location.search).get('col');
      if (col && (CONTENT_COLLECTIONS as readonly string[]).includes(col)) {
        return col as ContentCollectionName;
      }
    }
    return 'playbooks';
  });
  const [rows, setRows] = useState<AnyContentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ContentStatus>('ALL');
  const [banner, setBanner] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [isNewRow, setIsNewRow] = useState(false);
  const [optionsText, setOptionsText] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setIsAdmin(false);
        setAuthChecked(true);
        return;
      }
      try {
        const tokenRes = await u.getIdTokenResult();
        const claims = tokenRes.claims;
        const ok =
          claims.role === 'admin' ||
          claims.admin === true ||
          (u.email === ADMIN_EMAIL && u.emailVerified);
        setIsAdmin(ok);
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthChecked(true);
      }
    });
    return () => unsub();
  }, []);

  const canAccess = isAdmin || isDevPreview;

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }, [user]);

  const loadStatusAndCollection = useCallback(
    async (col: ContentCollectionName) => {
      setLoading(true);
      try {
        const token = await getToken();
        const [st, listRes] = await Promise.all([
          api.adminGetContentStatus(token),
          api.adminListContent(col, token),
        ]);
        setStatusInfo(st);
        setRows(listRes.rows);
      } catch (err) {
        setBanner({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Failed to load content store.',
        });
      } finally {
        setLoading(false);
      }
    },
    [getToken]
  );

  useEffect(() => {
    if (authChecked && canAccess) {
      void loadStatusAndCollection(activeCollection);
    }
  }, [authChecked, canAccess, activeCollection, loadStatusAndCollection]);

  const handleReload = async () => {
    setReloading(true);
    setBanner(null);
    try {
      const token = await getToken();
      const res = await api.adminReloadContent(token);
      await loadStatusAndCollection(activeCollection);
      setBanner({
        kind: 'ok',
        text: `Content cache reloaded (${res.storageMode} mode · ${new Date(res.loadedAt).toLocaleTimeString()}).`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Reload failed.',
      });
    } finally {
      setReloading(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setBanner(null);
    try {
      const token = await getToken();
      const res = await api.adminSeedContent(token);
      await loadStatusAndCollection(activeCollection);
      setBanner({
        kind: 'ok',
        text: `Seed check complete: ${res.seededCount} missing rows added (${res.storageMode} mode).`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Seed failed.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleStatus = async (row: AnyContentRow, nextStatus: ContentStatus) => {
    setBanner(null);
    try {
      const token = await getToken();
      const res = await api.adminSetContentStatus(activeCollection, row.id, nextStatus, token);
      setRows((prev) => prev.map((r) => (r.id === row.id ? res.row : r)));
      setBanner({
        kind: 'ok',
        text: `Updated "${row.id}" to ${nextStatus} (${res.storageMode}).`,
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    }
  };

  const openAddModal = () => {
    const blank = makeEmptyRow(activeCollection);
    setEditingRow(blank);
    setIsNewRow(true);
    setFormError(null);
    if (activeCollection === 'context_questions') {
      setOptionsText(serializeOptionsList(blank.options));
    }
  };

  const openEditModal = (row: AnyContentRow) => {
    setEditingRow({...row});
    setIsNewRow(false);
    setFormError(null);
    if (activeCollection === 'context_questions') {
      setOptionsText(serializeOptionsList((row as unknown as Record<string, unknown>).options));
    }
  };

  const handleSaveRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setFormError(null);

    try {
      const payload: Record<string, unknown> = {...editingRow};
      if (activeCollection === 'context_questions') {
        payload.options = parseOptionsList(optionsText);
      }

      const token = await getToken();
      const res = await api.adminSaveContentRow(activeCollection, payload, token);
      setRows((prev) => {
        const exists = prev.some((r) => r.id === res.row.id);
        return exists ? prev.map((r) => (r.id === res.row.id ? res.row : r)) : [res.row, ...prev];
      });
      setEditingRow(null);
      setBanner({
        kind: 'ok',
        text: `Saved "${res.row.id}" (${res.storageMode} mode).`,
      });
      const st = await api.adminGetContentStatus(token);
      setStatusInfo(st);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!q) return true;
      return JSON.stringify(row).toLowerCase().includes(q);
    });
  }, [rows, search, statusFilter]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        Checking permissions…
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#FAF7F0] text-[#1C1F4D] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6DFD1] rounded-2xl p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Admin access required</h1>
          <p className="text-sm text-[#5B5F7A] mt-2">
            Sign in with an admin account to manage Divtara content collections.
          </p>
          <a
            href="/"
            className="inline-block mt-4 px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-sm font-medium"
          >
            Back to app
          </a>
        </div>
      </div>
    );
  }

  const meta = COLLECTION_META[activeCollection];

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#1C1F4D] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="bg-white border border-[#E6DFD1] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-[#8C6D23] font-semibold">
              Divtara Admin · Content Store
            </div>
            <h1 className="text-2xl font-serif font-semibold mt-0.5">
              Firestore Content Manager
            </h1>
            <p className="text-sm text-[#5B5F7A] mt-1">
              Server caches content for 10 minutes. All seeded rows start as DRAFT.
              {statusInfo && (
                <span className="ml-2 text-xs text-[#7B7F98]">
                  · Mode: <b>{statusInfo.storageMode}</b> · Loaded:{' '}
                  {new Date(statusInfo.loadedAt).toLocaleTimeString()}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/console/review"
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium hover:bg-[#F3EFE6]"
            >
              Pack Review
            </a>
            <a
              href="/console/calls"
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium hover:bg-[#F3EFE6]"
            >
              Calls
            </a>
            <a
              href="/console/whatsapp"
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium hover:bg-[#F3EFE6]"
            >
              WhatsApp
            </a>
            <a
              href="/admin/chart"
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium hover:bg-[#F3EFE6]"
            >
              Chart Admin
            </a>
            <a
              href="/"
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium hover:bg-[#F3EFE6]"
            >
              Open App
            </a>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="px-3.5 py-2 rounded-xl border border-[#D8D1C2] bg-white text-sm font-medium hover:bg-[#F3EFE6] disabled:opacity-50"
            >
              {seeding ? 'Seeding…' : 'Seed missing'}
            </button>
            <button
              type="button"
              onClick={handleReload}
              disabled={reloading}
              className="px-4 py-2 rounded-xl bg-[#1C1F4D] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {reloading ? 'Reloading…' : 'Reload content'}
            </button>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl px-4 py-3 text-sm border ${
              banner.kind === 'ok'
                ? 'bg-[#EEF6F0] border-[#B7DBC2] text-[#1F5E34]'
                : 'bg-[#FDF1EF] border-[#F0C2BA] text-[#8E2B1E]'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Collection Tabs */}
        <div className="flex flex-wrap gap-2">
          {CONTENT_COLLECTIONS.map((col) => {
            const active = col === activeCollection;
            const count = statusInfo?.counts?.[col];
            return (
              <button
                key={col}
                type="button"
                onClick={() => {
                  setActiveCollection(col);
                  setSearch('');
                  setStatusFilter('ALL');
                }}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium border transition ${
                  active
                    ? 'bg-[#1C1F4D] text-white border-[#1C1F4D]'
                    : 'bg-white text-[#1C1F4D] border-[#E2DACB] hover:bg-[#F3EFE6]'
                }`}
              >
                {COLLECTION_META[col].title}
                {typeof count === 'number' && (
                  <span
                    className={`ml-1.5 text-xs ${active ? 'text-[#F2C96B]' : 'text-[#7A7E99]'}`}
                  >
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Toolbar */}
        <div className="bg-white border border-[#E6DFD1] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Filter ${meta.title.toLowerCase()}…`}
              className="flex-1 min-w-[180px] max-w-sm px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm bg-[#FAF7F0] focus:bg-white focus:outline-none focus:border-[#1C1F4D]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ContentStatus)}
              className="px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm bg-white"
            >
              <option value="ALL">All statuses ({rows.length})</option>
              <option value="DRAFT">DRAFT</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 rounded-xl bg-[#D99B26] text-[#1C1F4D] text-sm font-semibold hover:opacity-90"
          >
            + Add row
          </button>
        </div>

        {/* Table */}
        <div className="bg-white border border-[#E6DFD1] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F6F2E8] text-xs uppercase text-[#646883] border-b border-[#E6DFD1]">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Status</th>
                  {meta.columns.map((c) => (
                    <th key={c.key} className="px-4 py-3">
                      {c.label}
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={meta.columns.length + 3}
                      className="px-4 py-8 text-center text-[#7A7E99]"
                    >
                      Loading rows…
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={meta.columns.length + 3}
                      className="px-4 py-8 text-center text-[#7A7E99]"
                    >
                      No matching rows in {activeCollection}.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const rec = row as unknown as Record<string, unknown>;
                    return (
                      <tr key={row.id} className="hover:bg-[#FAF8F3]">
                        <td className="px-4 py-3 font-mono text-xs text-[#5B5F7A] whitespace-nowrap">
                          {row.id}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold ${
                              row.status === 'ACTIVE'
                                ? 'bg-[#E5F4E9] text-[#1F5E34]'
                                : row.status === 'INACTIVE'
                                  ? 'bg-[#F3E5E3] text-[#8E2B1E]'
                                  : 'bg-[#F8EED6] text-[#7D5B12]'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        {meta.columns.map((c) => {
                          let val = rec[c.key];
                          if (c.key === 'optionsSummary' && Array.isArray(rec.options)) {
                            val = (rec.options as ContextQuestionOption[])
                              .map((o) => o.label)
                              .join(', ');
                          }
                          return (
                            <td
                              key={c.key}
                              className="px-4 py-3 max-w-[280px] truncate"
                              title={val !== undefined && val !== null ? String(val) : ''}
                            >
                              {val !== undefined && val !== null && val !== '' ? String(val) : '—'}
                            </td>
                          );
                        })}
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="text-xs font-semibold text-[#1C1F4D] underline hover:opacity-75"
                          >
                            Edit
                          </button>
                          {row.status !== 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(row, 'ACTIVE')}
                              className="text-xs font-semibold text-[#1F5E34] underline hover:opacity-75"
                            >
                              Activate
                            </button>
                          )}
                          {row.status !== 'INACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(row, 'INACTIVE')}
                              className="text-xs font-semibold text-[#8E2B1E] underline hover:opacity-75"
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(row, 'DRAFT')}
                              className="text-xs font-semibold text-[#7D5B12] underline hover:opacity-75"
                            >
                              Restore Draft
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6DFD1] max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
              <h2 className="text-lg font-serif font-semibold">
                {isNewRow ? `Add ${meta.title} row` : `Edit ${String(editingRow.id)}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="text-sm text-[#646883] hover:text-[#1C1F4D]"
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="mt-3 rounded-xl px-3.5 py-2.5 text-sm bg-[#FDF1EF] border border-[#F0C2BA] text-[#8E2B1E]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveRow} className="mt-4 space-y-3.5">
              {meta.fields.map((field) => {
                const value = editingRow[field.name];

                if (field.kind === 'options_list') {
                  return (
                    <div key={field.name}>
                      <label className="block text-xs font-semibold text-[#5B5F7A] mb-1">
                        {field.label}
                      </label>
                      <textarea
                        rows={4}
                        required={field.required}
                        value={optionsText}
                        onChange={(e) => setOptionsText(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm font-mono"
                      />
                    </div>
                  );
                }

                if (field.kind === 'select') {
                  return (
                    <div key={field.name}>
                      <label className="block text-xs font-semibold text-[#5B5F7A] mb-1">
                        {field.label}
                      </label>
                      <select
                        required={field.required}
                        value={String(value ?? field.options?.[0] ?? '')}
                        onChange={(e) =>
                          setEditingRow((prev) =>
                            prev ? {...prev, [field.name]: e.target.value} : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm bg-white"
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (field.kind === 'textarea') {
                  return (
                    <div key={field.name}>
                      <label className="block text-xs font-semibold text-[#5B5F7A] mb-1">
                        {field.label}
                      </label>
                      <textarea
                        rows={2}
                        required={field.required}
                        placeholder={field.placeholder}
                        value={String(value ?? '')}
                        onChange={(e) =>
                          setEditingRow((prev) =>
                            prev ? {...prev, [field.name]: e.target.value} : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm"
                      />
                    </div>
                  );
                }

                if (field.kind === 'number') {
                  return (
                    <div key={field.name}>
                      <label className="block text-xs font-semibold text-[#5B5F7A] mb-1">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        required={field.required}
                        value={value === undefined || value === null ? '' : Number(value)}
                        onChange={(e) =>
                          setEditingRow((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  [field.name]:
                                    e.target.value === '' ? undefined : Number(e.target.value),
                                }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm"
                      />
                    </div>
                  );
                }

                return (
                  <div key={field.name}>
                    <label className="block text-xs font-semibold text-[#5B5F7A] mb-1">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      required={field.required}
                      disabled={field.name === 'id' && !isNewRow}
                      placeholder={field.placeholder}
                      value={String(value ?? '')}
                      onChange={(e) =>
                        setEditingRow((prev) =>
                          prev ? {...prev, [field.name]: e.target.value} : prev
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#D8D1C2] text-sm disabled:bg-[#F3EFE6] disabled:text-[#646883]"
                    />
                  </div>
                );
              })}

              <div className="pt-3 flex justify-end gap-2 border-t border-[#EFECE4]">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-xl border border-[#D8D1C2] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#1C1F4D] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save row'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
