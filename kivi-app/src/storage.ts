import { useEffect, useState } from 'react';

// localStorage can be blocked, full, or hold damaged data. None of that may stop the app.
export function readSetting(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (e) {
    return fallback;
  }
}

export function saveSetting(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {}
}

export function readList<T>(key: string, isItem: (x: any) => boolean, fallback: T[]): T[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(saved) ? saved.filter(x => x && isItem(x)) : fallback;
  } catch (e) {
    return fallback;
  }
}

/** A list that is still there after the window is closed or the page is reloaded. */
export function useSavedList<T>(key: string, isItem: (x: any) => boolean, initial: T[]) {
  const [list, setList] = useState<T[]>(() => readList(key, isItem, initial));
  useEffect(() => saveSetting(key, JSON.stringify(list)), [key, list]);
  return [list, setList] as const;
}
