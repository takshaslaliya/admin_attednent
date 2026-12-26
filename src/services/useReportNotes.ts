import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient from './apiClient';

export interface ReportNote { image: string; message: string }
type Notes = Record<number, ReportNote>;
export type NotesStatus = 'loading' | 'load-failed' | 'saving' | 'save-failed' | 'saved';

/** The note for all students; any other key is a students.id. */
export const FOR_ALL = 0;
const EMPTY: ReportNote = { image: '', message: '' };

/** What a student gets: their own text, else the one for all students. */
export function noteFor(notes: Notes, studentId?: number): ReportNote {
  const own = (studentId !== undefined && notes[studentId]) || EMPTY;
  const all = notes[FOR_ALL] || EMPTY;
  return {
    image: own.image.trim() ? own.image : all.image,
    message: own.message.trim() ? own.message : all.message
  };
}
export const hasOwnNote = (notes: Notes, studentId: number) =>
  Boolean(notes[studentId]?.image.trim() || notes[studentId]?.message.trim());

/**
 * The texts written for attendance reports. They are kept on the server for this login. What is not
 * saved yet also stays in this browser, so a refresh right after typing loses nothing.
 */
export function useReportNotes(active: boolean, loginKey: string) {
  const draftKey = `report_note_drafts:${loginKey}`;
  const [notes, setNotes] = useState<Notes>({});
  const [status, setStatus] = useState<NotesStatus>('loading');
  const latest = useRef<Notes>({});
  const unsaved = useRef<Notes>({});
  const loaded = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const saving = useRef<Promise<void> | null>(null);

  const show = useCallback((next: Notes) => { latest.current = next; setNotes(next); }, []);

  const keepDrafts = useCallback(() => {
    try {
      if (Object.keys(unsaved.current).length) localStorage.setItem(draftKey, JSON.stringify(unsaved.current));
      else localStorage.removeItem(draftKey);
    } catch { /* storage is full or blocked: the server copy still works */ }
  }, [draftKey]);

  /** Sends everything unsaved now, one request at a time. */
  const save = useCallback((): Promise<void> => {
    window.clearTimeout(timer.current);
    if (saving.current) return saving.current;
    const run = async () => {
      try {
        while (Object.keys(unsaved.current).length) {
          setStatus('saving');
          const sent = Object.entries(unsaved.current).slice(0, 500);
          await apiClient.put('/attendance/reports/notes', {
            notes: sent.map(([id, n]) => ({ student_id: Number(id), image_note: n.image, message: n.message }))
          });
          // Anything typed meanwhile is a new object and goes out in the next round.
          for (const [id, n] of sent) if (unsaved.current[Number(id)] === n) delete unsaved.current[Number(id)];
          keepDrafts();
        }
        setStatus('saved');
      } catch {
        setStatus('save-failed');
      } finally {
        saving.current = null;
      }
    };
    saving.current = run();
    return saving.current;
  }, [keepDrafts]);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await apiClient.get('/attendance/reports/notes', { skipCache: true });
      const next: Notes = {};
      for (const [id, n] of Object.entries<any>(res.data?.data || {})) next[Number(id)] = { image: n.image_note, message: n.message };
      let drafts: Notes = {};
      try { drafts = JSON.parse(localStorage.getItem(draftKey) || '{}'); } catch { /* unreadable draft */ }
      unsaved.current = { ...drafts, ...unsaved.current };
      loaded.current = true;
      show({ ...next, ...unsaved.current });
      setStatus('saved');
      if (Object.keys(unsaved.current).length) void save();
    } catch {
      setStatus('load-failed');
    }
  }, [draftKey, save, show]);

  useEffect(() => { if (active && !loaded.current) void load(); }, [active, load]);
  // Leaving the page: the draft in this browser covers what this last save does not finish.
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (Object.keys(unsaved.current).length) void save();
  }, [save]);

  const change = useCallback((ids: number[], patch: Partial<ReportNote>) => {
    const next = { ...latest.current };
    for (const id of ids) {
      next[id] = { ...(next[id] || EMPTY), ...patch };
      unsaved.current[id] = next[id];
    }
    show(next);
    keepDrafts();
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 600);
  }, [keepDrafts, save, show]);

  return { notes, status, change, save, reload: load };
}
