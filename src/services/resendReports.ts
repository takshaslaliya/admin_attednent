/** Failed reports to make and send again, passed from Message history to Attendance Reports. */
export interface ResendReports {
  recipient: 'parent' | 'student';
  session_type: string;
  start_date: string;
  end_date: string;
  /** Older sends did not keep the student's id: those are found by name and phone. */
  students: { id?: number; name: string; phone: string }[];
}

interface Candidate { student_id: number; name: string; phone_number: string; parent_phone: string }
const digits = (phone: string) => String(phone || '').replace(/\D/g, '').slice(-10);

/** The students of this report they belong to. One that fits nobody, or two students, is left out. */
export function matchResend(resend: ResendReports, students: Candidate[]): number[] {
  const found = resend.students.map((want) => {
    if (want.id) return students.some((s) => s.student_id === want.id) ? want.id : null;
    const same = students.filter((s) => s.name === want.name &&
      digits(resend.recipient === 'parent' ? s.parent_phone : s.phone_number) === digits(want.phone));
    return same.length === 1 ? same[0].student_id : null;
  });
  return [...new Set(found.filter((id): id is number => id !== null))];
}
