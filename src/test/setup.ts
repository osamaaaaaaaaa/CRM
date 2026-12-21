// Vitest setup file
//
// The suite asserts the Arabic copy, so the language is pinned to Arabic before any module reads
// the dictionary. jsdom reports an English browser, and the app follows the browser on a first
// visit, so without this the suite would run in English.
import { beforeEach } from 'vitest';
import { setLang } from '../i18n';

setLang('ar');

beforeEach(() => {
  setLang('ar');
});
