import type {
  AnyContentRow,
  AskChipRow,
  ContentCollectionName,
  ContentStatus,
  ContextQuestionRow,
  DailyNoteRow,
  FitLineRow,
  PlaybookRow,
  RatingArea,
  RatingsRuleRow,
  SituationRow,
  TarotArcana,
  TarotRow,
  WaTemplateRow,
} from '../../src/types/content.ts';
import type {RangeKey, SituationKey} from '../../src/types/divtara.ts';
import type {WaTriggerKey} from '../../src/types/ops.ts';

const VALID_STATUSES = new Set<ContentStatus>(['DRAFT', 'ACTIVE', 'INACTIVE']);
const VALID_SITUATIONS = new Set<SituationKey>([
  'career',
  'love',
  'money',
  'family',
  'decision',
  'stuck',
]);
const VALID_AREAS = new Set<RatingArea>(['career', 'love', 'money', 'energy']);
const VALID_RANGES = new Set<RangeKey>(['today', 'week', 'month']);
const VALID_ARCANA = new Set<TarotArcana>(['major', 'wands', 'cups', 'swords', 'pentacles']);
const VALID_WA_TRIGGERS = new Set<WaTriggerKey>([
  'plan_released',
  'call_scheduled',
  'call_reminder',
  'next_step_saved',
  'checkin_day_7',
  'checkin_day_30',
]);
const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function reqStr(obj: Record<string, unknown>, field: string, maxLen: number): string {
  const val = typeof obj[field] === 'string' ? obj[field].trim() : '';
  if (!val) throw new Error(`${field} is required.`);
  if (val.length > maxLen) throw new Error(`${field} must be at most ${maxLen} characters.`);
  return val;
}

function optStr(obj: Record<string, unknown>, field: string, maxLen: number): string | undefined {
  if (obj[field] === undefined || obj[field] === null || obj[field] === '') return undefined;
  if (typeof obj[field] !== 'string') throw new Error(`${field} must be a string.`);
  const trimmed = obj[field].trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLen) throw new Error(`${field} must be at most ${maxLen} characters.`);
  return trimmed;
}

function reqSituation(obj: Record<string, unknown>, field = 'situation'): SituationKey {
  const val = typeof obj[field] === 'string' ? obj[field].trim() : '';
  if (!VALID_SITUATIONS.has(val as SituationKey)) {
    throw new Error(`${field} must be one of: career, love, money, family, decision, stuck.`);
  }
  return val as SituationKey;
}

function reqStatus(obj: Record<string, unknown>): ContentStatus {
  const val = typeof obj.status === 'string' ? obj.status.trim().toUpperCase() : 'DRAFT';
  if (!VALID_STATUSES.has(val as ContentStatus)) {
    throw new Error('status must be DRAFT, ACTIVE, or INACTIVE.');
  }
  return val as ContentStatus;
}

function reqId(obj: Record<string, unknown>, fallbackPrefix: string): string {
  const raw = typeof obj.id === 'string' ? obj.id.trim() : '';
  const id = raw || `${fallbackPrefix}_${Date.now().toString(36)}`;
  if (!ID_RE.test(id)) {
    throw new Error('id must contain only letters, numbers, underscores, or hyphens (max 128).');
  }
  return id;
}

export function validateContentRow(
  collection: ContentCollectionName,
  raw: unknown
): AnyContentRow {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Row payload must be an object.');
  }
  const obj = raw as Record<string, unknown>;
  const status = reqStatus(obj);
  const updatedAt = new Date().toISOString();

  switch (collection) {
    case 'situations': {
      const key = reqSituation(obj, 'key');
      const id = typeof obj.id === 'string' && obj.id.trim() ? reqId(obj, key) : key;
      const sortOrder = Number(obj.sort_order ?? 1);
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 99) {
        throw new Error('sort_order must be an integer between 0 and 99.');
      }
      const row: SituationRow = {
        id,
        key,
        label: reqStr(obj, 'label', 60),
        icon: reqStr(obj, 'icon', 30),
        headline_default: reqStr(obj, 'headline_default', 160),
        win: reqStr(obj, 'win', 120),
        decision_question: reqStr(obj, 'decision_question', 180),
        call_note: reqStr(obj, 'call_note', 220),
        lean_left: reqStr(obj, 'lean_left', 40),
        lean_right: reqStr(obj, 'lean_right', 40),
        coach_type: reqStr(obj, 'coach_type', 60),
        practice: reqStr(obj, 'practice', 140),
        sort_order: sortOrder,
        status,
        updatedAt,
      };
      return row;
    }

    case 'context_questions': {
      const situation = reqSituation(obj);
      const qIdx = Number(obj.question_index);
      if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx > 5) {
        throw new Error('question_index must be an integer between 0 and 5.');
      }
      if (!Array.isArray(obj.options) || obj.options.length < 2 || obj.options.length > 8) {
        throw new Error('options must be an array of 2 to 8 {label, chip} entries.');
      }
      const options = obj.options.map((o, i) => {
        if (!o || typeof o !== 'object') {
          throw new Error(`options[${i}] must be an object.`);
        }
        const rec = o as Record<string, unknown>;
        const label = reqStr(rec, 'label', 60);
        const chip = typeof rec.chip === 'string' && rec.chip.trim() ? rec.chip.trim().slice(0, 60) : label;
        return {label, chip};
      });
      const defaultOpt = Number(obj.default_option ?? 0);
      if (!Number.isInteger(defaultOpt) || defaultOpt < 0 || defaultOpt >= options.length) {
        throw new Error('default_option must be a valid option index.');
      }
      const row: ContextQuestionRow = {
        id: reqId(obj, `${situation}_q${qIdx}`),
        situation,
        question_index: qIdx,
        label: reqStr(obj, 'label', 100),
        options,
        default_option: defaultOpt,
        status,
        updatedAt,
      };
      return row;
    }

    case 'playbooks': {
      const situation = reqSituation(obj);
      const row: PlaybookRow = {
        id: reqId(obj, `pb_${situation}`),
        situation,
        stage: reqStr(obj, 'stage', 60),
        step_1: reqStr(obj, 'step_1', 180),
        due_1: reqStr(obj, 'due_1', 60),
        step_2: reqStr(obj, 'step_2', 180),
        due_2: reqStr(obj, 'due_2', 60),
        step_3: reqStr(obj, 'step_3', 180),
        due_3: reqStr(obj, 'due_3', 60),
        coach_type: reqStr(obj, 'coach_type', 60),
        practice: reqStr(obj, 'practice', 140),
        status,
        updatedAt,
      };
      return row;
    }

    case 'daily_notes': {
      const situation = reqSituation(obj);
      const row: DailyNoteRow = {
        id: reqId(obj, `dn_${situation}`),
        situation,
        line: reqStr(obj, 'line', 140),
        insight: reqStr(obj, 'insight', 320),
        action: reqStr(obj, 'action', 200),
        low_energy_action: reqStr(obj, 'low_energy_action', 200),
        good_hour_label: reqStr(obj, 'good_hour_label', 120),
        ...(optStr(obj, 'hour_window', 40) ? {hour_window: optStr(obj, 'hour_window', 40)} : {}),
        status,
        updatedAt,
      };
      return row;
    }

    case 'ratings_rules': {
      const area = typeof obj.area === 'string' ? obj.area.trim().toLowerCase() : '';
      if (!VALID_AREAS.has(area as RatingArea)) {
        throw new Error('area must be one of: career, love, money, energy.');
      }
      const rating = Number(obj.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        throw new Error('rating must be an integer between 1 and 5.');
      }
      const rawRange = typeof obj.range === 'string' ? obj.range.trim().toLowerCase() : 'today';
      const range = VALID_RANGES.has(rawRange as RangeKey) ? (rawRange as RangeKey) : 'today';
      const row: RatingsRuleRow = {
        id: reqId(obj, `rr_${area}`),
        area: area as RatingArea,
        transit_condition: reqStr(obj, 'transit_condition', 80),
        rating,
        line: reqStr(obj, 'line', 140),
        range,
        status,
        updatedAt,
      };
      return row;
    }

    case 'tarot': {
      const rawArcana = typeof obj.arcana === 'string' ? obj.arcana.trim().toLowerCase() : undefined;
      if (rawArcana && !VALID_ARCANA.has(rawArcana as TarotArcana)) {
        throw new Error('arcana must be major, wands, cups, swords, or pentacles.');
      }
      const num = obj.number !== undefined && obj.number !== null ? Number(obj.number) : undefined;
      if (num !== undefined && (!Number.isInteger(num) || num < 0 || num > 100)) {
        throw new Error('number must be an integer between 0 and 100.');
      }
      const row: TarotRow = {
        id: reqId(obj, 'tarot'),
        card: reqStr(obj, 'card', 80),
        reflection: reqStr(obj, 'reflection', 220),
        ...(rawArcana ? {arcana: rawArcana as TarotArcana} : {}),
        ...(num !== undefined ? {number: num} : {}),
        status,
        updatedAt,
      };
      return row;
    }

    case 'ask_chips': {
      const situation = reqSituation(obj);
      const sortOrder = Number(obj.sort_order ?? 1);
      if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 99) {
        throw new Error('sort_order must be an integer between 0 and 99.');
      }
      const row: AskChipRow = {
        id: reqId(obj, `ask_${situation}`),
        situation,
        question: reqStr(obj, 'question', 120),
        sort_order: sortOrder,
        status,
        updatedAt,
      };
      return row;
    }

    case 'fit_lines': {
      const situation = reqSituation(obj);
      const subStatus = optStr(obj, 'sub_status', 60);
      const row: FitLineRow = {
        id: reqId(obj, `fit_${situation}`),
        situation,
        user_status: reqStr(obj, 'user_status', 60),
        ...(subStatus ? {sub_status: subStatus} : {}),
        line: reqStr(obj, 'line', 320),
        status,
        updatedAt,
      };
      return row;
    }

    case 'waTemplates': {
      const trigger = typeof obj.trigger === 'string' ? obj.trigger.trim() : '';
      if (!VALID_WA_TRIGGERS.has(trigger as WaTriggerKey)) {
        throw new Error(
          'trigger must be one of: plan_released, call_scheduled, call_reminder, next_step_saved, checkin_day_7, checkin_day_30.'
        );
      }
      const row: WaTemplateRow = {
        id: reqId(obj, `wa_${trigger}`),
        trigger: trigger as WaTriggerKey,
        label: reqStr(obj, 'label', 80),
        body: reqStr(obj, 'body', 600),
        status,
        updatedAt,
      };
      return row;
    }
  }
}
