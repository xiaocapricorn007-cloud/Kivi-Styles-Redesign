import type { KeyboardEvent } from 'react';

/** Makes a clickable div or icon reachable with Tab and usable with Enter or Space. */
export const press = (action: () => void, label?: string) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': label,
  onClick: action,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      action();
    }
  },
});
