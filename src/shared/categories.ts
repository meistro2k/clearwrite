import type { IssueCategory } from './types';

export interface CategoryMeta {
  category: IssueCategory;
  label: string;
  color: string;
  bgColor: string;
  borderColor: string;
  underlineStyle: 'solid' | 'wavy';
}

export const CATEGORY_META: Record<IssueCategory, CategoryMeta> = {
  correctness: {
    category: 'correctness',
    label: 'Correctness',
    color: '#E11D48',
    bgColor: '#FFF1F2',
    borderColor: '#FECDD3',
    underlineStyle: 'solid',
  },
  clarity: {
    category: 'clarity',
    label: 'Clarity',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    underlineStyle: 'solid',
  },
  style: {
    category: 'style',
    label: 'Style & Punctuation',
    color: '#7C3AED',
    bgColor: '#F5F3FF',
    borderColor: '#DDD6FE',
    underlineStyle: 'solid',
  },
};

const CORRECTNESS_KINDS = new Set([
  'Spelling',
  'Typo',
  'Grammar',
  'Agreement',
  'BoundaryError',
  'Capitalization',
  'Malapropism',
  'Eggcorn',
  'WordOrder',
  'Nonstandard',
]);

const CLARITY_KINDS = new Set([
  'Readability',
  'Redundancy',
  'Repetition',
  'WordChoice',
  'Usage',
]);

export function classifyLintCategory(lintKind: string, message = ''): IssueCategory {
  if (CORRECTNESS_KINDS.has(lintKind)) {
    return 'correctness';
  }
  if (CLARITY_KINDS.has(lintKind)) {
    return 'clarity';
  }
  // Harper tags some article/grammar fixes under Miscellaneous; elevate obvious correctness errors to red.
  if (
    lintKind === 'Miscellaneous' &&
    /\b(incorrect|indefinite article|misspelled|missing|should be)\b/i.test(message)
  ) {
    return 'correctness';
  }
  return 'style';
}
