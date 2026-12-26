import { InputHTMLAttributes, useEffect, useRef, useState } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onValue: (value: string) => void;
};

/**
 * A search box that keeps the typing to itself and tells the page 200 ms after the last key
 * (at once on Enter, on leaving the box, or when cleared), so a list of hundreds of students
 * is not drawn again for every letter.
 */
export const DebouncedInput = ({ value, onValue, onKeyDown, onBlur, ...rest }: Props) => {
  const [text, setText] = useState(value);
  const timer = useRef<number | undefined>(undefined);
  const reported = useRef(value);

  // The page changed it (for example a "clear filters" button).
  useEffect(() => {
    if (value === reported.current) return;
    window.clearTimeout(timer.current);
    reported.current = value;
    setText(value);
  }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const report = (next: string) => {
    window.clearTimeout(timer.current);
    if (next === reported.current) return;
    reported.current = next;
    onValue(next);
  };
  return <input {...rest} value={text}
    onChange={(e) => {
      const next = e.target.value;
      setText(next);
      window.clearTimeout(timer.current);
      if (!next) report(next); else timer.current = window.setTimeout(() => report(next), 200);
    }}
    onKeyDown={(e) => { if (e.key === 'Enter') report(text); onKeyDown?.(e); }}
    onBlur={(e) => { report(text); onBlur?.(e); }}/>;
};
