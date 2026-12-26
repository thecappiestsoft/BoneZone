/** Jedyny plik w tym folderze, który różni się między Blood Rush i Bone Zone. */
import type { Level } from '../types';
import { levelName } from '../data/catalog';
import { t } from '../i18n';

export { L as tr } from '../i18n';
export { defaultBank } from '../engine/bank';
export const levelText = (l: Level) => t(levelName(l));
export const APP = 'bonezone';
export const TITLE = 'Bone Zone';
export const PAGE = 'https://app.cappysoft.pl/BoneZone/';
