/** What a mistake is about: the learner's weak spots are counted by these. `kind` is the short word shown beside the explanation. */
export const TOPICS = {
  'qua-khu': { label: 'thì quá khứ', kind: 'Ngữ pháp' },
  'hien-tai': { label: 'thì hiện tại', kind: 'Ngữ pháp' },
  'hoan-thanh': { label: 'thì hoàn thành', kind: 'Ngữ pháp' },
  'tuong-lai': { label: 'nói chuyện sắp tới', kind: 'Ngữ pháp' },
  'dieu-kien': { label: 'câu có if', kind: 'Ngữ pháp' },
  'chia-dong-tu': { label: 'chia động từ', kind: 'Ngữ pháp' },
  be: { label: 'động từ be', kind: 'Ngữ pháp' },
  'dang-tu': { label: 'dạng của từ', kind: 'Ngữ pháp' },
  'mao-tu': { label: 'a, an, the', kind: 'Ngữ pháp' },
  'gioi-tu': { label: 'giới từ', kind: 'Ngữ pháp' },
  'so-nhieu': { label: 'số ít, số nhiều', kind: 'Ngữ pháp' },
  'trat-tu': { label: 'thứ tự từ', kind: 'Ngữ pháp' },
  'cau-hoi': { label: 'câu hỏi', kind: 'Ngữ pháp' },
  'so-sanh': { label: 'so sánh', kind: 'Ngữ pháp' },
  'dung-tu': { label: 'chọn từ', kind: 'Dùng từ' },
  'tung-chu': { label: 'dịch từng chữ', kind: 'Dịch từng chữ' },
  'sai-nghia': { label: 'lệch nghĩa', kind: 'Sai nghĩa' },
  'thieu-y': { label: 'thiếu ý', kind: 'Thiếu ý' },
  'chinh-ta': { label: 'chính tả', kind: 'Chính tả' },
} as const;
export type Topic = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as Topic[];
export const isTopic = (t: unknown): t is Topic => typeof t === 'string' && Object.hasOwn(TOPICS, t);

/** A mistake Vietnamese learners often make in this very sentence: caught without any AI. */
export interface Slip {
  /** The wrong words, a pattern (see core/pattern.ts). */
  wrong: string;
  /** What stands there instead; '' = nothing. */
  right: string;
  topic: Topic;
  /** One short Vietnamese sentence; English words between *stars* are printed bold. */
  why: string;
}

export interface Sentence {
  vi: string;
  /** The answer shown to the learner. */
  model: string;
  /** Other right answers, as patterns: "{Luckily|Thankfully}, he wasn't {mad|angry}." */
  also: readonly string[];
  /** A nudge first, the words second. */
  hints: readonly [string, string];
  slips: readonly Slip[];
  /** The everyday structure it is built on (content/frames.ts). */
  frame?: string;
}

/** One everyday structure ("mẫu câu"), the thing the app teaches. */
export interface Frame {
  id: string;
  level: Level;
  /** As the learner should remember it: "end up doing". */
  en: string;
  /** What it says, in Vietnamese. */
  vi: string;
  /** How it is used, one or two short sentences; English between *stars*. */
  note: string;
  drills: readonly Drill[];
}
export type Drill = Pick<Sentence, 'vi' | 'model' | 'also'>;

export type Level = 1 | 2 | 3 | 4;
export const LEVELS: Record<Level, string> = { 1: 'Dễ', 2: 'Vừa', 3: 'Khó', 4: 'Rất khó' };
/** What a passage is about, for choosing one. (A `Topic` is what a mistake is about.) */
export const THEMES = { nha: 'Nhà cửa', viec: 'Công việc', an: 'Ăn uống', mua: 'Mua sắm', di: 'Đi lại', khoe: 'Sức khỏe', ban: 'Bạn bè', tien: 'Tiền bạc', giay: 'Dịch vụ', choi: 'Giải trí' } as const;
export type Theme = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as Theme[];
export const LEVEL_IDS: readonly Level[] = [1, 2, 3, 4];

export interface Passage {
  id: string;
  title: string;
  level: Level;
  /** What it is about; the learner's own texts have none. */
  theme?: Theme;
  sentences: readonly Sentence[];
  /** Made from the learner's own text. */
  own?: boolean;
}

/** A piece of the learner's sentence: as it is, or with what is wrong and what stands there instead. */
export type Seg = { same: string } | { wrong: string; right: string; /** Which of the grade's mistakes this is, where it is known. */ by?: number };
export interface Mistake {
  topic: Topic;
  why: string;
  /** The learner's words it is about, and what stands there instead (from the AI). */
  wrong?: string;
  right?: string;
}
export interface Grade {
  /** 'unsure' = nobody could tell (no AI, or it did not answer): the learner compares and decides. */
  verdict: 'ok' | 'bad' | 'unsure';
  head: string;
  sub?: string;
  segs: Seg[];
  mistakes: Mistake[];
  /** The mistakes stand in the order of the marked places, one for each. */
  paired?: boolean;
}
