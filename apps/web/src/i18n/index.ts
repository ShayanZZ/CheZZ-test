import { signal } from '@preact/signals';
import { en, type Catalog, type MessageKey } from './en';

export type { MessageKey } from './en';

export type Locale = 'en';
export type MessageParams = Record<string, string | number>;

const catalogs: Record<Locale, Catalog> = { en };

/** Active UI locale. Reading `.value` inside a component re-renders it when the locale changes. */
export const locale = signal<Locale>('en');

/** Replace `{name}` placeholders; unknown placeholders are left untouched. */
export function format(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = params[name];
    return value === undefined ? match : String(value);
  });
}

/** Translate a catalog key. Every user-facing string goes through this function. */
export function t(key: MessageKey, params?: MessageParams): string {
  return format(catalogs[locale.value][key], params);
}

/** Translate a key built at run time (for example `level.club`). Unknown keys are returned unchanged. */
export function tKey(key: string, params?: MessageParams): string {
  const message = (catalogs[locale.value] as Record<string, string | undefined>)[key];
  return message === undefined ? key : format(message, params);
}
