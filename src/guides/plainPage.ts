import { GuideSource } from './types';

// One page with a section for each step, for a guide with nothing to pick or add before its sections
// can be used
export const PLAIN_PAGE: NonNullable<GuideSource['page']> = {
  header: () => null,
  useBlocked: () => false,
  notice: () => null,
};
