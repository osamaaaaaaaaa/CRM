import { t } from '../../i18n';

/**
 * The copy for the integrations screen, from the dictionary.
 *
 * It used to live here so two agents could work in the same tree without colliding in `ar.ts`;
 * the strings are in `ar.ts` and `en.ts` under `integrations` now, and this keeps the name the
 * screen already imports. It is read when the module loads, which is why the language switch
 * reloads: a module-level read cannot follow a change made after it ran.
 */
export const arIntegrations = t.integrations;
