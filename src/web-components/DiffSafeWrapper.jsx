import DiffChecker from '../DiffChecker.jsx';
import cssContent from '../DiffChecker.css?inline';
import { createSafeWrapper } from './createSafeWrapper.jsx';

export default createSafeWrapper({
  Component: DiffChecker,
  css: cssContent,
  tagName: 'diff-checker',
  styleId: 'diff-checker-styles',
  logPrefix: 'Diff Checker'
});
