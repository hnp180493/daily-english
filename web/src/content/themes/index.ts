import an from './an';
import ban from './ban';
import choi from './choi';
import di from './di';
import giay from './giay';
import khoe from './khoe';
import mua from './mua';
import nha from './nha';
import tien from './tien';
import viec from './viec';
import type { Passage, Theme } from '../../core/types';

/** The passages written first, level by level; the others live here, a file for each theme. */
const FIRST: Partial<Record<Theme, readonly string[]>> = {
  nha: ['con-khong-an', 'mat-dien-thoai', 'sua-may-lanh', 'cai-nhau', 'don-nha', 'dong-y-mua-nha'],
  viec: ['di-tre', 'lam-o-nha', 'ket-thang-may', 'phong-van', 'may-tinh-hu', 'doi-viec', 'bai-thuyet-trinh'],
  an: ['com-toi'],
  mua: ['di-sieu-thi'],
  di: ['cuoi-tuan', 'ky-nghi', 'hoc-lai-xe', 'nho-chuyen-bay', 'xe-hu', 'chay-tron-mua'],
  khoe: ['ca-phe', 'tap-the-duc', 'khong-ngu-duoc', 'ba-gia'],
  ban: ['hang-xom', 'di-an-cuoi', 'hen-ban-cu'],
  tien: ['cho-muon-tien'],
  choi: ['me-hoc-dien-thoai', 'nghi-mang'],
};
const themeOf = new Map(Object.entries(FIRST).flatMap(([t, ids]) => ids.map((id) => [id, t as Theme] as const)));
export const withTheme = (x: Passage): Passage => ({ ...x, theme: themeOf.get(x.id) });

/** One passage of each theme in turn, so the days do not bring ten about the same thing in a row. */
const byTheme: Record<Theme, readonly Passage[]> = { nha, viec, an, mua, di, khoe, ban, tien, giay, choi };
const lists = Object.entries(byTheme).map(([t, list]) => list.map((x) => ({ ...x, theme: t as Theme })));
export const BY_THEME: readonly Passage[] = Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat();
