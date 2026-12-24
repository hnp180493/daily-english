// Which level and which passages are being looked at, on Hôm nay and in Kho bài, and what opening one does.
import { useState } from 'react';
import { PASSAGES } from '../content';
import { levelLessons, startLesson } from '../core/plan';
import type { Progress } from '../core/progress';
import { settings } from '../core/settings';
import type { Level, Passage } from '../core/types';
import { go } from './nav';

export const FILTERS = [['all', 'Tất cả'], ['new', 'Chưa làm'], ['half', 'Đang dở'], ['done', 'Đã xong']] as const;
export type Filter = (typeof FILTERS)[number][0];

/** What is being looked at, kept while the app is open: a lesson leads away from the list and back to it. */
let looked: { mine: Level | 0; level: Level } | null = null;
let filtered: Filter = 'all';
export const lookAt = (level: Level, filter: Filter = 'all'): void => {
  looked = { mine: settings.get().level, level };
  filtered = filter;
};
export function useLevel(): [Level, (l: Level) => void] {
  const mine = settings.use().level;
  const [, again] = useState(0);
  // choosing another level to learn (in Cài đặt, on another machine) shows that one
  const level = looked && looked.mine === mine ? looked.level : mine || 1;
  return [level, (l) => {
    looked = { mine, level: l };
    again((n) => n + 1);
  }];
}
export function useFilter(): [Filter, (f: Filter) => void] {
  const [f, set] = useState(filtered);
  return [f, (x) => set((filtered = x))];
}

export const lessonLevels = (p: Progress) => (l: Level) => {
  const { all, done } = levelLessons(l, p);
  return { all, done, text: done ? `Xong ${done}/${all}` : `${all} bài` };
};

export const passagesOf = (level: Level): readonly Passage[] => PASSAGES.filter((x) => x.level === level);
export function openLesson(x: Passage): void {
  // the first passage picked says which level the learner wants
  if (!settings.get().level && !x.own) settings.set({ ...settings.get(), level: x.level }); // `at` stays: a level really chosen on another machine wins
  startLesson(x);
  go('#/dich');
}
