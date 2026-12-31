import { readList, saveSetting } from './storage';

export interface StickyNote {
  id: number;
  text: string;
  color: string;
  rotation: number;
  x: number;
  y: number;
}

export const NOTES_KEY = 'whispurr_notes';
export const isNote = (n: any) => [n.id, n.rotation, n.x, n.y].every(v => typeof v === 'number') && [n.text, n.color].every(v => typeof v === 'string');

export const DEFAULT_NOTES: StickyNote[] = [
  { id: 1, text: "Buy catnip\nSchedule vet appointment\nClean the litter box", color: "bg-[#e8d5b5]", rotation: -3, x: 20, y: 10 },
  { id: 2, text: "Project ideas:\n- AI voice assistant\n- MockOS prototype\n- Add more cats", color: "bg-[#d5e8b5]", rotation: 4, x: -10, y: 40 },
  { id: 3, text: "Remember to drink water!", color: "bg-[#b5d5e8]", rotation: -2, x: 30, y: -20 },
  { id: 4, text: "Call Mom at 6 PM", color: "bg-[#e8b5c5]", rotation: 5, x: -20, y: 10 },
];

/** Saves a note from the desktop. The ScratchPad may be closed, so the note goes to storage as well as to any open window. */
export function addNote(text: string) {
  const note: StickyNote = {
    id: Date.now(),
    text,
    color: "bg-[#e8d5b5]",
    rotation: (Math.random() - 0.5) * 10,
    x: (Math.random() - 0.5) * 40,
    y: (Math.random() - 0.5) * 40,
  };
  saveSetting(NOTES_KEY, JSON.stringify([...readList(NOTES_KEY, isNote, DEFAULT_NOTES), note]));
  window.dispatchEvent(new CustomEvent('add-sticky-note', { detail: note }));
}
