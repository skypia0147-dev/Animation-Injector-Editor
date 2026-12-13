import {t} from '../i18n/index.ts';

/** The compile result in one line, for the toolbar, the results panel and the toast: failed as soon as one error is
 *  left, passed otherwise (the one place that picks the word, so an error never reads as a pass). */
export const compileSummary = (errors: number, warnings: number) =>
  t(errors ? 'compile.failed' : 'compile.passed', {errors, warnings});
