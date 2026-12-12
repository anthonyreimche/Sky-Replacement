// Sky Replacement, a Safelight extension (GPL-3.0-or-later).
// What goes wrong, worded for the person in any language: an error carries its
// English message as a key with values, which the panel translates when it
// shows it. Its own message is the English, filled in.

export type MessageValue = string | number | Error;

export type Translate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

const fill = (key: string, values: Readonly<Record<string, string | number>>): string =>
  key.replace(/\{(\w+)\}/g, (token, name: string) => (values[name] === undefined ? token : String(values[name])));

const english: Translate = (key, values = {}) => fill(key, values);

export class SkyError extends Error {
  constructor(readonly key: string, readonly values: Readonly<Record<string, MessageValue>> = {}) {
    super(english(key, words(values, english)));
  }
}

function words(values: Readonly<Record<string, MessageValue>>, t: Translate): Record<string, string | number> {
  return Object.fromEntries(Object.entries(values).map(([name, v]) => [name, v instanceof Error ? say(v, t) : v]));
}

/** What `e` says in the language `t` speaks: a SkyError, and any error it
 *  carries, by its key; any other error in its own words. */
export function say(e: unknown, t: Translate): string {
  if (e instanceof SkyError) return t(e.key, words(e.values, t));
  return e instanceof Error ? e.message : String(e);
}
