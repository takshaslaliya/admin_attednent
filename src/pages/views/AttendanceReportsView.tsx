import { useSendFrom } from '../../context/SendFromContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { matchResend, ResendReports } from '../../services/resendReports';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { FOR_ALL, hasOwnNote, noteFor, useReportNotes } from '../../services/useReportNotes';
import { permissions } from '../../services/whatsappAccounts';
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  TrendingUp,
  Calendar,
  Search,
  Filter,
  Download,
  Send,
  Eye,
  Check,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
  Phone,
  Home,
  ArrowUpDown,
  History,
  FileSpreadsheet,
  CheckSquare,
  Square,
  Edit3,
  Save,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Tag,
  Printer,
  Copy,
  Layers,
  FileText
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { DailyAttendanceChart, DAILY_SERIES } from '../../components/DailyAttendanceChart';
import { DebouncedInput } from '../../components/DebouncedInput';
import apiClient from '../../services/apiClient';
import { HamsCard } from '../../components/HamsCard';
import './AttendanceReportsView.css';

// Only needed when a report image is made.
const html2canvas = async (el: HTMLElement, options: object): Promise<HTMLCanvasElement> =>
  (await import('html2canvas')).default(el, options);

export interface MonthBreakdownItem {
  year: number;
  period: string;
  month_key: string;
  total_days: number;
  leave_days: number;
  sessions: Record<string, {
    conducted: number;
    attended: number;
    percentage: number;
  }>;
  overall_conducted: number;
  overall_attended: number;
  overall_percentage: number;
}

type Recipient = 'parent' | 'student' | 'both';

interface RecipientTag { id: number; name: string }

interface StudentDetail {
  tags?: RecipientTag[];
  student_id: number;
  student_code: string;
  name: string;
  phone_number: string;
  parent_phone: string;
  room_number: string;
  floor_id: number;
  city?: string | null;
  student_status?: string | null;
  is_active?: boolean;
  is_alumni?: boolean;
  sessions_conducted: number;
  sessions_attended: number;
  total_absences: number;
  total_leaves?: number;
  attendance_percentage: number;
  late_arrivals: number;
  on_time_count: number;
  last_attendance_date: string | null;
  last_attendance_time: string | null;
  monthly_breakdown?: MonthBreakdownItem[];
  history_omitted?: boolean;
  attendance_history: Array<{
    date: string;
    session_type: string;
    status: 'present' | 'late' | 'absent' | 'leave';
    marked_time?: string | null;
    source: string;
  }>;
}

interface SummaryData {
  total_registered_students: number;
  total_students_present: number;
  total_students_absent: number;
  total_students_leave?: number;
  total_leave_instances?: number;
  overall_attendance_percentage: number;
  total_late_arrivals: number;
  total_on_time_count: number;
  total_sessions_conducted: number;
  monthly_breakdown?: MonthBreakdownItem[];
  daily_trends: Array<{
    date: string;
    present: number;
    absent: number;
    late: number;
    on_time: number;
    leave?: number;
  }>;
  punctuality_breakdown: {
    on_time: number;
    late: number;
    absent: number;
    leave?: number;
  };
}

export interface SessionOptionItem {
  key: string;
  label: string;
  emoji: string;
  type?: 'all' | 'live' | 'oneday';
  icon_name?: string;
  session_date?: string;
}

// The sessions and their names always come from the server.
const DEFAULT_SESSION_OPTIONS: SessionOptionItem[] = [
  { key: 'all', label: 'All Sessions', emoji: '✨', type: 'all' },
];

const yearLabel = (y: string) =>
  y === 'none' ? 'Year not known' : `${y}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<string, string>)[y] || 'th'} Year`;

const PRESET_DATE_RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7days', label: 'Last 7 Days' },
  { key: '30days', label: 'Last 30 Days' },
  { key: '3months', label: 'Last 3 Months' },
  { key: '6months', label: 'Last 6 Months' },
];

export const DEFAULT_PARENT_TEMPLATE = `🏛️ *HARI SAURABH HOSTEL*
📋 *Official Attendance Report*
━━━━━━━━━━━━━━━━━━━━━━━━━
Respected Parent/Guardian of *{student_name}*,

Here is the attendance report for the period *{start_date}* to *{end_date}*:

👤 *Student Name:* {student_name}
🚪 *Room Number:* {room_number}
⏰ *Session Category:* {session_name}

📊 *Attendance Performance:*
• Total Sessions Conducted: *{sessions_conducted}*
• Sessions Attended: *{sessions_attended}*
• Total Absences: *{total_absences}*
• On-Time Arrivals: *{on_time_count}*
• Late Arrivals: *{late_arrivals}*
• Attendance Rate: *{attendance_percentage}%* ({performance_rating})
• Last Recorded Attendance: *{last_attendance_date}*
{admin_note}
━━━━━━━━━━━━━━━━━━━━━━━━━
_For queries, please contact the Hostel Warden / Administration._
_Hostel Attendance & Management System (HAMS)_`;

export const DEFAULT_STUDENT_TEMPLATE = `🏛️ *HARI SAURABH HOSTEL*
📋 *Official Attendance Report*
━━━━━━━━━━━━━━━━━━━━━━━━━
Dear *{student_name}*,

Here is the attendance report for the period *{start_date}* to *{end_date}*:

👤 *Student Name:* {student_name}
🚪 *Room Number:* {room_number}
⏰ *Session Category:* {session_name}

📊 *Attendance Performance:*
• Total Sessions Conducted: *{sessions_conducted}*
• Sessions Attended: *{sessions_attended}*
• Total Absences: *{total_absences}*
• On-Time Arrivals: *{on_time_count}*
• Late Arrivals: *{late_arrivals}*
• Attendance Rate: *{attendance_percentage}%* ({performance_rating})
• Last Recorded Attendance: *{last_attendance_date}*
{admin_note}
━━━━━━━━━━━━━━━━━━━━━━━━━
_Hostel Attendance & Management System (HAMS)_`;

const TEMPLATE_VARIABLES = [
  { tag: '{student_name}', label: 'Student Name' },
  { tag: '{room_number}', label: 'Room No' },
  { tag: '{student_code}', label: 'Code' },
  { tag: '{session_name}', label: 'Session' },
  { tag: '{start_date}', label: 'Start Date' },
  { tag: '{end_date}', label: 'End Date' },
  { tag: '{sessions_conducted}', label: 'Conducted' },
  { tag: '{sessions_attended}', label: 'Attended' },
  { tag: '{total_absences}', label: 'Absent' },
  { tag: '{on_time_count}', label: 'On-Time' },
  { tag: '{late_arrivals}', label: 'Late' },
  { tag: '{attendance_percentage}', label: 'Percentage' },
  { tag: '{performance_rating}', label: 'Rating' },
  { tag: '{last_attendance_date}', label: 'Last Date' },
  { tag: '{admin_note}', label: 'Admin Note' },
];

export const AttendanceReportsView: React.FC = () => {
  const askSender = useSendFrom();
  // Opened by "Send again" in Message history: that report's dates and sessions, with its failed students.
  const navigate = useNavigate();
  const location = useLocation();
  const [resend, setResend] = useState<ResendReports | null>(location.state?.resend || null);
  const confirm = useConfirm();
  const [collecting, setCollecting] = useState('');
  const { admin } = useAuth();
  const personalNumber = permissions(admin?.role).personal;
  // Multi-Session Selection State
  const [selectedSessions, setSelectedSessions] = useState<string[]>(resend ? resend.session_type.split(',') : ['all']);

  // Date Filter Modes & Dates
  const [filterMode, setFilterMode] = useState<'preset' | 'month' | 'custom'>(resend ? 'custom' : 'preset');
  const [selectedPreset, setSelectedPreset] = useState('30days');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [startDate, setStartDate] = useState(resend?.start_date || '');
  const [endDate, setEndDate] = useState(resend?.end_date || '');
  const [floorFilter, setFloorFilter] = useState('all');
  const [studentTypeFilter, setStudentTypeFilter] = useState<'regular' | 'alumni' | 'both'>(resend ? 'both' : 'regular');
  const [yearFilter, setYearFilter] = useState('all'); // year of study: '1', '2', ... or 'none'
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [cityFilter, setCityFilter] = useState('');
  const [debouncedCityFilter, setDebouncedCityFilter] = useState('');
  const [availableCities, setAvailableCities] = useState<string[]>([]);

  // Available metadata
  const [availableMonths, setAvailableMonths] = useState<Array<{ value: string; label: string }>>([]);
  const [minDate, setMinDate] = useState('');
  const [maxDate, setMaxDate] = useState('');

  // Report Data
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [students, setStudents] = useState<StudentDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Main Screen Table View Mode ('students' table or 'month_matrix' spreadsheet)
  const [mainTableViewMode, setMainTableViewMode] = useState<'students' | 'month_matrix'>('students');

  // Matrix Filter State (matching Image 2 & 3)
  const [matrixStudentFilter, setMatrixStudentFilter] = useState('all');
  const [matrixRoomFilter, setMatrixRoomFilter] = useState('all');

  // Search & Filtering inside Table
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'present' | 'absent' | 'late' | 'on_time' | 'low' | 'leave'>('all');
  const [sortBy, setSortBy] = useState<'pct_desc' | 'pct_asc' | 'name_asc' | 'name_desc' | 'room_asc' | 'late_desc'>('pct_desc');

  // Chart Series Visibility Toggles
  const [chartSeries, setChartSeries] = useState<{
    present: boolean;
    absent: boolean;
    late: boolean;
    leave: boolean;
  }>({
    present: true,
    absent: true,
    late: true,
    leave: true,
  });

  // Bulk Selection
  const [checkedIds, setSelectedStudentIds] = useState<number[] | null>(null);
  const reportKey = JSON.stringify([selectedSessions, startDate, endDate, floorFilter, studentTypeFilter, yearFilter, cityFilter.trim().toLowerCase()]);
  const [loadedReportKey, setLoadedReportKey] = useState('');
  const reportReady = !loading && !error && reportKey === loadedReportKey;
  const [recipientTags, setRecipientTags] = useState<RecipientTag[]>([]);

  // Modals & Preview Configuration
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [sendTo, setSendTo] = useState({ parent: true, student: false });
  const noRecipient = !sendTo.parent && !sendTo.student;
  const previewRecipient: Recipient = sendTo.parent && sendTo.student ? 'both' : sendTo.student ? 'student' : 'parent';
  const [activePreviewTab, setActivePreviewTab] = useState<'report_card' | 'message_text'>('report_card');
  // Texts for the image and the WhatsApp message: one for all students, or a student's own.
  const reportNotes = useReportNotes(previewModalOpen, `${admin?.role || ''}:${admin?.id || ''}`);
  const [noteScope, setNoteScope] = useState<'all' | 'one'>('all');
  const noteBoxesRef = useRef<HTMLDivElement>(null);
  const [sendingNotifications, setSendingNotifications] = useState(false);
  const [sendProgress, setSendProgress] = useState<string>('');
  const [attachReportImage, setAttachReportImage] = useState<boolean>(true);
  const [isExportingImage, setIsExportingImage] = useState<boolean>(false);
  const [exportingStudent, setExportingStudent] = useState<StudentDetail | null>(null);

  // References for capturing visual report card images & deduplicating rapid multi-session requests
  const reportCardRef = useRef<HTMLDivElement>(null);
  const exportCardRef = useRef<HTMLDivElement>(null);
  const latestRequestIdRef = useRef<number>(0);

  // Delivery Status Modal
  const [deliveryStatusModalOpen, setDeliveryStatusModalOpen] = useState(false);
  const [deliveryResults, setDeliveryResults] = useState<any>(null);

  // Student History Drawer/Modal
  const [historyModalStudent, setHistoryModalStudent] = useState<StudentDetail | null>(null);

  // Customizable Message Templates State
  const [templates, setTemplates] = useState<Record<string, string>>({
    parent_report: DEFAULT_PARENT_TEMPLATE,
    student_report: DEFAULT_STUDENT_TEMPLATE
  });
  const [activeTemplateText, setActiveTemplateText] = useState<string>(DEFAULT_PARENT_TEMPLATE);
  const [isEditingTemplate, setIsEditingTemplate] = useState<boolean>(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState<boolean>(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [previewStudentId, setPreviewStudentId] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Dynamic Session Options loaded from backend (Live Sessions + One-Day Attendance Sessions)
  const [sessionOptions, setSessionOptions] = useState<SessionOptionItem[]>(DEFAULT_SESSION_OPTIONS);

  // Computed Session Values
  const sessionType = useMemo(() => {
    if (selectedSessions.includes('all') || selectedSessions.length === 0) return 'all';
    return selectedSessions.join(',');
  }, [selectedSessions]);

  const sessionLabel = useMemo(() => {
    if (selectedSessions.includes('all')) return 'All Sessions';
    return selectedSessions
      .map((k) => sessionOptions.find((s) => s.key === k)?.label || k.toUpperCase())
      .join(' + ');
  }, [selectedSessions, sessionOptions]);

  const activeSessionKeys = useMemo(() => {
    if (selectedSessions.includes('all')) {
      return sessionOptions.filter((o) => o.key !== 'all').map((o) => o.key);
    }
    return selectedSessions;
  }, [selectedSessions, sessionOptions]);

  // Multi-Session Toggle Handler
  const handleToggleSession = (key: string) => {
    if (key === 'all') {
      setSelectedSessions(['all']);
      return;
    }
    setSelectedSessions((prev) => {
      if (prev.includes('all')) {
        return [key];
      }
      if (prev.includes(key)) {
        const filtered = prev.filter((k) => k !== key);
        return filtered.length === 0 ? ['all'] : filtered;
      }
      const updated = [...prev, key];
      const individualKeys = sessionOptions.filter((o) => o.key !== 'all').map((o) => o.key);
      const hasAll = individualKeys.length > 0 && individualKeys.every((k) => updated.includes(k));
      return hasAll ? ['all'] : updated;
    });
  };

  // Header class selector for spreadsheet columns
  const getSessionHeaderClass = (key: string) => {
    if (key === 'aarti') return 'th-cat-aarti';
    if (key === 'sabha' || key === 'weekly_assembly') return 'th-cat-sabha';
    if (key === 'lunch' || key === 'c_language_class') return 'th-cat-lunch';
    if (key === 'dinner' || key === 'meeting') return 'th-cat-dinner';
    if (key === 'night') return 'th-cat-night';
    if (key.startsWith('oneday_')) return 'th-cat-dates';
    if (key === 'dates') return 'th-cat-dates';
    if (key === 'year') return 'th-cat-year';
    return 'th-cat-other';
  };

  const getSessionBgColor = (sKey: string) => {
    if (sKey === 'aarti') return '#fffbeb';
    if (sKey === 'sabha' || sKey === 'weekly_assembly') return '#f0fdf4';
    if (sKey === 'lunch' || sKey === 'c_language_class') return '#fff7ed';
    if (sKey === 'dinner' || sKey === 'meeting') return '#faf5ff';
    if (sKey === 'night') return '#eef2ff';
    if (sKey.startsWith('oneday_')) return '#f0f9ff';
    return '#f8fafc';
  };

  const getSessionTextColor = (sKey: string) => {
    if (sKey === 'aarti') return '#9a3412';
    if (sKey === 'sabha' || sKey === 'weekly_assembly') return '#166534';
    if (sKey === 'lunch' || sKey === 'c_language_class') return '#c2410c';
    if (sKey === 'dinner' || sKey === 'meeting') return '#6b21a8';
    if (sKey === 'night') return '#3730a3';
    if (sKey.startsWith('oneday_')) return '#0369a1';
    return '#0f172a';
  };

  const getSessionIcon = (sKey: string) => {
    const opt = sessionOptions.find((o) => o.key === sKey);
    if (opt?.emoji) return opt.emoji;
    if (sKey === 'aarti') return '🪔';
    if (sKey === 'sabha' || sKey === 'weekly_assembly') return '👥';
    if (sKey === 'c_language_class') return '💻';
    if (sKey === 'meeting') return '✨';
    if (sKey === 'night') return '🌙';
    if (sKey.startsWith('oneday_')) return '📅';
    return '📋';
  };

  // Matrix layout mode: 'stacked' (per-section tables) vs 'combined' (wide spreadsheet)
  const [matrixLayoutMode, setMatrixLayoutMode] = useState<'stacked' | 'combined'>('stacked');

  // Available Rooms for filter dropdown
  const availableRooms = useMemo(() => {
    const rooms = new Set<string>();
    students.forEach((s) => {
      if (s.room_number && s.room_number !== 'N/A') {
        rooms.add(String(s.room_number));
      }
    });
    return Array.from(rooms).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [students]);

  // The month-wise student dropdown lists only the chosen room's students.
  const matrixStudentOptions = useMemo(
    () => (matrixRoomFilter === 'all' ? students : students.filter((s) => String(s.room_number) === matrixRoomFilter)),
    [students, matrixRoomFilter]
  );

  // Initialize bounds, presets & templates on mount
  useEffect(() => {
    fetchSessionConfig();
    fetchTemplates();
    if (!resend) applyPresetRange('30days');
  }, []);

  // Fetch templates from database
  const fetchTemplates = async () => {
    try {
      const res = await apiClient.get('/attendance/reports/templates');
      if (res.data?.success && res.data?.data) {
        setTemplates((prev) => ({
          ...prev,
          ...res.data.data
        }));
      }
    } catch (e) {
      console.warn('Failed to fetch attendance report templates, using defaults:', e);
    }
  };

  // Sync active template when preview recipient or saved templates change
  useEffect(() => {
    const key = previewRecipient === 'student' ? 'student_report' : 'parent_report';
    setActiveTemplateText(templates[key] || (previewRecipient === 'student' ? DEFAULT_STUDENT_TEMPLATE : DEFAULT_PARENT_TEMPLATE));
  }, [previewRecipient, templates]);

  const formatLocalYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const subtractMonthsSafe = (base: Date, months: number) => {
    const target = new Date(base.getFullYear(), base.getMonth() - months, 1);
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(base.getDate(), lastDay));
    return target;
  };

  // Fetch session config & available 6-month bounds from backend
  const fetchSessionConfig = async () => {
    try {
      const res = await apiClient.get('/attendance/reports/sessions');
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setMinDate(d.min_date);
        setMaxDate(d.max_date);

        // Dynamically load all active live sessions + one-day sessions from database
        if (Array.isArray(d.sessions) && d.sessions.length > 0) {
          const dynamicList: SessionOptionItem[] = d.sessions.map((s: any) => ({
            key: String(s.key).toLowerCase(),
            label: s.name || s.label || s.key,
            emoji: s.emoji || getSessionIcon(s.key),
            type: s.type || (s.key === 'all' ? 'all' : s.key.startsWith('oneday_') ? 'oneday' : 'live'),
            icon_name: s.icon_name,
            session_date: s.session_date
          }));
          setSessionOptions(dynamicList);
        }

        const serverMonths: Array<{ value: string; label: string }> = Array.isArray(d.available_months) ? [...d.available_months] : [];
        if (!serverMonths.some((m) => m.value === 'last_6_months')) {
          serverMonths.unshift({
            value: 'last_6_months',
            label: `📊 All Last 6 Months (${d.min_date} to ${d.max_date})`
          });
        }
        setAvailableMonths(serverMonths);
        setSelectedMonth(serverMonths[0]?.value || 'last_6_months');
      }
    } catch (e) {
      console.warn('Failed to load session config, using defaults:', e);
    }
  };

  const applyPresetRange = (presetKey: string) => {
    setSelectedPreset(presetKey);
    const today = new Date();
    const end = maxDate || formatLocalYMD(today);
    let start = end;

    if (presetKey === 'today') {
      start = end;
    } else if (presetKey === 'yesterday') {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      start = formatLocalYMD(y);
      setEndDate(start);
      setStartDate(start);
      return;
    } else if (presetKey === '7days') {
      const d = new Date(today);
      d.setDate(d.getDate() - 7);
      start = formatLocalYMD(d);
    } else if (presetKey === '30days') {
      const d = new Date(today);
      d.setDate(d.getDate() - 30);
      start = formatLocalYMD(d);
    } else if (presetKey === '3months') {
      start = formatLocalYMD(subtractMonthsSafe(today, 3));
    } else if (presetKey === '6months') {
      start = minDate || formatLocalYMD(subtractMonthsSafe(today, 6));
    }

    setStartDate(start);
    setEndDate(end);
  };

  const handleMonthChange = (monthVal: string) => {
    setSelectedMonth(monthVal);
    const todayStr = maxDate || formatLocalYMD(new Date());

    if (monthVal === 'last_6_months') {
      const sixMonthsAgoStr = minDate || formatLocalYMD(subtractMonthsSafe(new Date(), 6));
      setStartDate(sixMonthsAgoStr);
      setEndDate(todayStr);
      return;
    }

    const [y, m] = monthVal.split('-').map(Number);
    if (y && m) {
      const start = `${y}-${String(m).padStart(2, '0')}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const monthEnd = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      // Do not extend current month past today's date
      const cappedEnd = monthEnd > todayStr && start <= todayStr ? todayStr : monthEnd;
      setStartDate(start);
      setEndDate(cappedEnd);
    }
  };

  // Debounce city text input so typing does not spam report API requests
  useEffect(() => {
    const trimmed = cityFilter.trim();
    if (!trimmed) {
      setDebouncedCityFilter('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedCityFilter(trimmed), 300);
    return () => window.clearTimeout(timer);
  }, [cityFilter]);

  // Generate Report
  const handleGenerateReport = async (cityOverride?: string) => {
    const reqId = ++latestRequestIdRef.current;
    const effectiveCity = (cityOverride !== undefined ? cityOverride : cityFilter).trim();
    const reqReportKey = JSON.stringify([selectedSessions, startDate, endDate, floorFilter, studentTypeFilter, yearFilter, effectiveCity.toLowerCase()]);
    setLoading(true);
    setCollecting('');
    setError(null);
    try {
      const payload: any = {
        session_type: sessionType,
        start_date: startDate,
        end_date: endDate,
        floor_id: floorFilter,
        student_type: studentTypeFilter,
        academic_year: yearFilter,
        ...(effectiveCity ? { city: effectiveCity } : {}),
        include_tags: true
      };

      let res = await apiClient.post('/attendance/reports/generate', payload);
      // A long range is collected once from the old portal: keep asking until it is ready.
      while (reqId === latestRequestIdRef.current && res.data?.code === 'PREPARING') {
        setCollecting(res.data.message);
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (reqId !== latestRequestIdRef.current) return;
        res = await apiClient.post('/attendance/reports/generate', payload);
      }
      if (reqId !== latestRequestIdRef.current) return;

      if (res.data?.success && res.data?.data) {
        setSummary(res.data.data.summary);
        setStudents(res.data.data.students || []);
        if (Array.isArray(res.data.data.available_cities)) {
          setAvailableCities(res.data.data.available_cities);
        }
        if (Array.isArray(res.data.data.available_academic_years)) {
          setAvailableYears(res.data.data.available_academic_years.map(String));
        }
        setLoadedReportKey(reqReportKey);
      } else {
        setError(res.data?.message || 'Failed to generate report');
      }
    } catch (err: any) {
      if (reqId !== latestRequestIdRef.current) return;
      console.error('Error generating report:', err);
      setError(err.response?.data?.message || err.message || 'Error communicating with attendance server');
    } finally {
      if (reqId === latestRequestIdRef.current) {
        setLoading(false);
        setCollecting('');
      }
    }
  };
  // Leaving the page stops waiting for a long report, and stops a send that is still being prepared.
  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => { onPage.current = false; latestRequestIdRef.current++; };
  }, []);

  // The report for "Send again" is ready: select its students and open the send window.
  useEffect(() => {
    if (!resend || !reportReady) return;
    const ids = matchResend(resend, students);
    setResend(null);
    navigate(location.pathname, { replace: true, state: null });
    setSelectedStudentIds(ids);
    if (ids.length) {
      setSendTo({ parent: resend.recipient === 'parent', student: resend.recipient === 'student' });
      setPreviewStudentId(ids[0]);
      setNoteScope(ids.length === 1 ? 'one' : 'all');
      setPreviewModalOpen(true);
    }
    const missing = resend.students.length - ids.length;
    if (missing > 0) alert(`${missing} of ${resend.students.length} students could not be found in this report. Please select them yourself.`);
  }, [resend, reportReady, students]);

  // Closing the tab now would stop the send.
  useEffect(() => {
    if (!sendingNotifications) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sendingNotifications]);
  const closePreview = () => { if (!sendingNotifications) setPreviewModalOpen(false); };

  // Auto-generate report whenever filters change in preset or month mode
  useEffect(() => {
    if (startDate && endDate && filterMode !== 'custom') {
      handleGenerateReport(debouncedCityFilter);
    }
  }, [sessionType, startDate, endDate, floorFilter, studentTypeFilter, yearFilter, debouncedCityFilter, filterMode]);

  // In custom mode, still auto-refresh if sessionType, floorFilter, studentTypeFilter, or city toggles
  useEffect(() => {
    if (startDate && endDate && filterMode === 'custom') {
      handleGenerateReport(debouncedCityFilter);
    }
  }, [sessionType, floorFilter, studentTypeFilter, yearFilter, debouncedCityFilter]);

  // Robust Monthly Breakdown Fallback Helpers
  const getStudentBreakdown = (student: StudentDetail | null | undefined): MonthBreakdownItem[] => {
    if (!student) return [];
    if (student.monthly_breakdown && student.monthly_breakdown.length > 0) {
      return student.monthly_breakdown;
    }

    const map = new Map<string, {
      year: number;
      period: string;
      month_key: string;
      dates: Set<string>;
      leaves: number;
      sessions: Record<string, { conducted: number; attended: number }>;
    }>();

    (student.attendance_history || []).forEach((h) => {
      const ym = h.date.slice(0, 7);
      if (!map.has(ym)) {
        const [y, m] = ym.split('-');
        const d = new Date(Number(y), Number(m) - 1, 1);
        const period = d.toLocaleString('en-US', { month: 'short', year: 'numeric' }).replace(' ', '-');
        map.set(ym, {
          year: Number(y),
          period,
          month_key: ym,
          dates: new Set(),
          leaves: 0,
          sessions: {}
        });
      }
      const entry = map.get(ym)!;
      entry.dates.add(h.date);
      if (h.status === 'leave') entry.leaves++;
      const st = h.session_type.toLowerCase();
      if (!entry.sessions[st]) entry.sessions[st] = { conducted: 0, attended: 0 };
      entry.sessions[st].conducted++;
      if (h.status === 'present' || h.status === 'late') entry.sessions[st].attended++;
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([_, v]) => {
        const sessRecord: Record<string, { conducted: number; attended: number; percentage: number }> = {};
        let totalC = 0;
        let totalA = 0;
        for (const [sKey, sVal] of Object.entries(v.sessions)) {
          totalC += sVal.conducted;
          totalA += sVal.attended;
          sessRecord[sKey] = {
            conducted: sVal.conducted,
            attended: sVal.attended,
            percentage: sVal.conducted > 0 ? Math.round((sVal.attended / sVal.conducted) * 100) : 0
          };
        }
        return {
          year: v.year,
          period: v.period,
          month_key: v.month_key,
          total_days: v.dates.size,
          leave_days: v.leaves,
          sessions: sessRecord,
          overall_conducted: totalC,
          overall_attended: totalA,
          overall_percentage: totalC > 0 ? Math.round((totalA / totalC) * 100) : 0
        };
      });
  };

  const getSummaryBreakdown = (): MonthBreakdownItem[] => {
    if (summary?.monthly_breakdown && summary.monthly_breakdown.length > 0) {
      return summary.monthly_breakdown;
    }

    const map = new Map<string, {
      year: number;
      period: string;
      month_key: string;
      total_days: number;
      leave_days: number;
      sessions: Record<string, { conducted: number; attended: number }>;
    }>();

    students.forEach((stu) => {
      const sBreakdown = getStudentBreakdown(stu);
      sBreakdown.forEach((sb) => {
        if (!map.has(sb.month_key)) {
          map.set(sb.month_key, {
            year: sb.year,
            period: sb.period,
            month_key: sb.month_key,
            total_days: 0,
            leave_days: 0,
            sessions: {}
          });
        }
        const agg = map.get(sb.month_key)!;
        agg.total_days += sb.total_days;
        agg.leave_days += sb.leave_days;
        for (const [sk, sv] of Object.entries(sb.sessions)) {
          if (!agg.sessions[sk]) agg.sessions[sk] = { conducted: 0, attended: 0 };
          agg.sessions[sk].conducted += sv.conducted;
          agg.sessions[sk].attended += sv.attended;
        }
      });
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([_, v]) => {
        const sessRecord: Record<string, { conducted: number; attended: number; percentage: number }> = {};
        let totalC = 0;
        let totalA = 0;
        for (const [sKey, sVal] of Object.entries(v.sessions)) {
          totalC += sVal.conducted;
          totalA += sVal.attended;
          sessRecord[sKey] = {
            conducted: sVal.conducted,
            attended: sVal.attended,
            percentage: sVal.conducted > 0 ? Math.round((sVal.attended / sVal.conducted) * 100) : 0
          };
        }
        return {
          year: v.year,
          period: v.period,
          month_key: v.month_key,
          total_days: v.total_days,
          leave_days: v.leave_days,
          sessions: sessRecord,
          overall_conducted: totalC,
          overall_attended: totalA,
          overall_percentage: totalC > 0 ? Math.round((totalA / totalC) * 100) : 0
        };
      });
  };

  // Displayed Rows for the Main Screen Month-Wise Matrix (matching spreadsheet in Image 2 & 3)
  const displayedMatrixRows = useMemo(() => {
    if (matrixStudentFilter !== 'all') {
      const stu = students.find((s) => s.name === matrixStudentFilter || String(s.student_id) === matrixStudentFilter);
      return getStudentBreakdown(stu);
    }
    if (matrixRoomFilter !== 'all') {
      const roomStudents = students.filter((s) => String(s.room_number) === matrixRoomFilter);
      if (roomStudents.length === 1) {
        return getStudentBreakdown(roomStudents[0]);
      }
      const map = new Map<string, MonthBreakdownItem>();
      roomStudents.forEach((stu) => {
        const sBreakdown = getStudentBreakdown(stu);
        sBreakdown.forEach((sb) => {
          if (!map.has(sb.month_key)) {
            map.set(sb.month_key, { ...sb, sessions: { ...sb.sessions } });
          } else {
            const item = map.get(sb.month_key)!;
            item.total_days += sb.total_days;
            item.leave_days += sb.leave_days;
            item.overall_conducted += sb.overall_conducted;
            item.overall_attended += sb.overall_attended;
            for (const [sk, sv] of Object.entries(sb.sessions)) {
              if (!item.sessions[sk]) {
                item.sessions[sk] = { ...sv };
              } else {
                item.sessions[sk].conducted += sv.conducted;
                item.sessions[sk].attended += sv.attended;
              }
            }
          }
        });
      });
      return Array.from(map.values()).map((item) => {
        for (const [_, sv] of Object.entries(item.sessions)) {
          sv.percentage = sv.conducted > 0 ? Math.round((sv.attended / sv.conducted) * 100) : 0;
        }
        item.overall_percentage = item.overall_conducted > 0 ? Math.round((item.overall_attended / item.overall_conducted) * 100) : 0;
        return item;
      });
    }
    return getSummaryBreakdown();
  }, [matrixStudentFilter, matrixRoomFilter, students, summary]);

  // Filtered & Sorted Students
  const tableStudents = useMemo(() => {
    return students
      .filter((stu) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchName = stu.name.toLowerCase().includes(q);
          const matchPhone = stu.phone_number?.includes(q) || stu.parent_phone?.includes(q);
          const matchRoom = String(stu.room_number).toLowerCase().includes(q);
          const matchCode = String(stu.student_code).toLowerCase().includes(q);
          const matchCity = (stu.city || '').toLowerCase().includes(q);
          if (!matchName && !matchPhone && !matchRoom && !matchCode && !matchCity) return false;
        }

        if (statusFilter === 'present') return stu.sessions_attended > 0;
        if (statusFilter === 'absent') return stu.sessions_attended === 0;
        if (statusFilter === 'late') return stu.late_arrivals > 0;
        if (statusFilter === 'on_time') return stu.on_time_count > 0;
        if (statusFilter === 'low') return stu.attendance_percentage < 75;
        if (statusFilter === 'leave') return (stu.total_leaves || 0) > 0;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'pct_desc') return b.attendance_percentage - a.attendance_percentage;
        if (sortBy === 'pct_asc') return a.attendance_percentage - b.attendance_percentage;
        if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
        if (sortBy === 'name_desc') return b.name.localeCompare(a.name);
        if (sortBy === 'room_asc') return String(a.room_number).localeCompare(String(b.room_number));
        if (sortBy === 'late_desc') return b.late_arrivals - a.late_arrivals;
        return 0;
      });
  }, [students, searchQuery, statusFilter, sortBy]);

  const tagOptions = useMemo(() => {
    const options = new Map<number, RecipientTag>();
    for (const student of students) {
      for (const tag of student.tags || []) options.set(tag.id, tag);
    }
    // Retain a missing tag after refresh so an empty match never means everyone.
    for (const tag of recipientTags) if (!options.has(tag.id)) options.set(tag.id, tag);
    return Array.from(options.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [students, recipientTags]);

  const filteredStudents = useMemo(() => {
    if (!recipientTags.length) return tableStudents;
    const ids = new Set(recipientTags.map(tag => tag.id));
    return tableStudents.filter(student => student.tags?.some(tag => ids.has(tag.id)));
  }, [tableStudents, recipientTags]);

  const selectedStudentIds = useMemo(() => {
    if (!reportReady) return [];
    const checked = checkedIds === null ? null : new Set(checkedIds);
    return Array.from(new Set(filteredStudents
      .map(student => student.student_id)
      .filter(id => !checked || checked.has(id))));
  }, [checkedIds, filteredStudents, reportReady]);

  const changeRecipientTags = (tags: RecipientTag[]) => {
    setRecipientTags(tags);
    setSelectedStudentIds(tags.length ? tableStudents.map(student => student.student_id) : []);
  };

  // Bulk Selection Handlers
  const handleSelectAll = () => {
    if (selectedStudentIds.length === filteredStudents.length) {
      setSelectedStudentIds([]);
    } else {
      setSelectedStudentIds(filteredStudents.map((s) => s.student_id));
    }
  };

  const handleToggleStudent = (id: number) => {
    setSelectedStudentIds(selectedStudentIds.includes(id)
      ? selectedStudentIds.filter(selected => selected !== id)
      : [...selectedStudentIds, id]);
  };

  // Open Preview Modal
  const handleOpenPreview = (recipient: 'parent' | 'student') => {
    setSendTo({ parent: recipient === 'parent', student: recipient === 'student' });
    setIsEditingTemplate(false);
    setSaveSuccessMessage(null);
    setActivePreviewTab('report_card');
    const key = recipient === 'parent' ? 'parent_report' : 'student_report';
    setActiveTemplateText(templates[key] || (recipient === 'parent' ? DEFAULT_PARENT_TEMPLATE : DEFAULT_STUDENT_TEMPLATE));
    if (selectedStudentIds.length > 0) {
      setPreviewStudentId(selectedStudentIds[0]);
    }
    setNoteScope(selectedStudentIds.length === 1 ? 'one' : 'all');
    setPreviewModalOpen(true);
  };

  // Direct View Report for a specific student row
  const handleViewStudentReport = (stu: StudentDetail) => {
    setSelectedStudentIds([stu.student_id]);
    setPreviewStudentId(stu.student_id);
    setActivePreviewTab('report_card');
    setSendTo({ parent: true, student: false });
    setNoteScope('one');
    setPreviewModalOpen(true);
  };

  // Insert variable tag into template textarea at cursor
  const handleInsertVariable = (tag: string) => {
    if (!textareaRef.current) {
      setActiveTemplateText((prev) => prev + tag);
      return;
    }
    const textarea = textareaRef.current;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const current = activeTemplateText;
    const updated = current.substring(0, start) + tag + current.substring(end);
    setActiveTemplateText(updated);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + tag.length, start + tag.length);
    }, 0);
  };

  // Save modified template to backend database
  const handleSaveTemplate = async () => {
    setIsSavingTemplate(true);
    setSaveSuccessMessage(null);
    const templateKey = previewRecipient === 'student' ? 'student_report' : 'parent_report';
    try {
      const res = await apiClient.post('/attendance/reports/templates', {
        template_key: templateKey,
        content: activeTemplateText
      });
      if (res.data?.success) {
        setTemplates((prev) => ({
          ...prev,
          [templateKey]: activeTemplateText
        }));
        setSaveSuccessMessage('Template saved.');
        setIsEditingTemplate(false);
        setTimeout(() => setSaveSuccessMessage(null), 4000);
      } else {
        alert(res.data?.message || 'Failed to save template');
      }
    } catch (err: any) {
      console.error('Failed to save template:', err);
      alert(err.response?.data?.message || err.message || 'Error saving template to server');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  // Reset template back to standard default
  const handleResetTemplate = () => {
    const defaultText = previewRecipient === 'student' ? DEFAULT_STUDENT_TEMPLATE : DEFAULT_PARENT_TEMPLATE;
    setActiveTemplateText(defaultText);
  };

  // Wait two animation frames so React renders offscreen card before canvas capture
  const waitForDomPaint = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });

  // Render and capture high-DPI visual report card as PNG base64
  const captureReportCardImage = async (targetEl?: HTMLElement | null, scale = 2): Promise<string | null> => {
    const el = targetEl || reportCardRef.current;
    if (!el) return null;
    try {
      const canvas = await html2canvas(el, {
        scale,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200,
      });
      return canvas.toDataURL('image/png');
    } catch (err) {
      console.error('Failed to capture report card canvas:', err);
      return null;
    }
  };

  // Render & capture personalized report card PNG for a specific student via offscreen exporter
  // Never returns without an image: a report sent without it would be empty.
  const captureStudentSpecificImage = async (stu: StudentDetail): Promise<string> => {
    for (let attempt = 0; attempt < 3; attempt++) {
      setExportingStudent(stu);
      await waitForDomPaint();
      if (!onPage.current) throw new Error('You left the page before all reports were ready, so nothing was sent. Please send again and stay on the page until it says the reports are queued.');
      const image = exportCardRef.current && await captureReportCardImage(exportCardRef.current, 1.75);
      if (image?.startsWith('data:image/')) return image;
    }
    throw new Error(`The report image for ${stu.name} could not be made, so nothing was sent. Please try again.`);
  };

  // Download visual report card image as PNG file
  const handleDownloadReportImage = async () => {
    setIsExportingImage(true);
    try {
      const imgData = await captureReportCardImage();
      if (!imgData) {
        alert('Could not render report card image. Please ensure the card is visible.');
        return;
      }
      const stuName = (currentPreviewStudent?.name || 'Student').replace(/\s+/g, '_');
      const link = document.createElement('a');
      link.download = `Attendance_Report_${stuName}_${startDate}_to_${endDate}.png`;
      link.href = imgData;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      alert('Error generating image: ' + err.message);
    } finally {
      setIsExportingImage(false);
    }
  };

  // Copy visual report card image to clipboard
  const handleCopyReportImage = async () => {
    if (!reportCardRef.current) return;
    setIsExportingImage(true);
    try {
      const canvas = await html2canvas(reportCardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200,
      });
      canvas.toBlob(async (blob) => {
        if (blob && (navigator.clipboard as any)?.write) {
          try {
            await (navigator.clipboard as any).write([
              new (window as any).ClipboardItem({ 'image/png': blob })
            ]);
            alert('Visual report card image copied to clipboard! You can paste it directly into WhatsApp or documents.');
          } catch (clipErr) {
            console.warn('Clipboard write failed, downloading file instead:', clipErr);
            const link = document.createElement('a');
            link.download = `Attendance_Report_${(currentPreviewStudent?.name || 'Student').replace(/\s+/g, '_')}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
          }
        } else {
          alert('Clipboard image copy not supported in this browser. Downloading PNG image instead.');
          const link = document.createElement('a');
          link.download = `Attendance_Report_${(currentPreviewStudent?.name || 'Student').replace(/\s+/g, '_')}.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();
        }
        setIsExportingImage(false);
      }, 'image/png');
    } catch (err: any) {
      alert('Error exporting image: ' + err.message);
      setIsExportingImage(false);
    }
  };

  // Print official report card
  const handlePrintReport = () => {
    window.print();
  };

  // Dispatch Notifications (generates personalized per-student PNG images in safe batches)
  const handleSendNotifications = async () => {
    if (selectedStudentIds.length === 0) return;
    const plural = selectedStudentIds.length > 1 ? 's' : '';
    const who = previewRecipient === 'both'
      ? `${selectedStudentIds.length} parent${plural} and ${selectedStudentIds.length} student${plural}`
      : `${selectedStudentIds.length} ${previewRecipient}${plural}`;
    void reportNotes.save();
    const picked = await askSender({
      title: 'Send Attendance Reports',
      message: `Reports go to ${who}, one at a time with a 2–3 second pause. You can pause it in WhatsApp Message History.`,
      confirmText: `Send to ${who}`,
      // A leader's reports go from Main unless they pick their own number.
      current: personalNumber ? 'default' : undefined
    });
    if (!picked) return;
    setSendingNotifications(true);
    setSendProgress('');

    let jobId: number | null = null;

    try {
      const baseIdempotencyKey = crypto.randomUUID();
      const BATCH_SIZE = attachReportImage ? 8 : 25;
      const totalSelected = selectedStudentIds.length;
      // The queue counts messages: two for each student when both get one.
      const perStudent = previewRecipient === 'both' ? 2 : 1;
      const combinedResults: any[] = [];
      let totalSent = 0;
      let totalFailed = 0;

      for (let startIdx = 0; startIdx < totalSelected; startIdx += BATCH_SIZE) {
        const batchIds = selectedStudentIds.slice(startIdx, startIdx + BATCH_SIZE);
        const batchNumber = Math.floor(startIdx / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(totalSelected / BATCH_SIZE);

        let studentImagesMap: Record<number, string> | undefined = undefined;
        if (attachReportImage) {
          studentImagesMap = {};
          for (let j = 0; j < batchIds.length; j++) {
            const sid = batchIds[j];
            const stuObj = students.find((s) => s.student_id === sid);
            if (!stuObj) throw new Error('The report changed while it was being prepared, so nothing was sent. Please try again.');
            setSendProgress(`Rendering report image ${startIdx + j + 1}/${totalSelected}...`);
            studentImagesMap[sid] = await captureStudentSpecificImage(stuObj);
          }
        }

        setSendProgress(
          totalBatches > 1
            ? `Preparing batch ${batchNumber}/${totalBatches}...`
            : `Preparing reports (${totalSelected})...`
        );

        const payload: any = {
          recipient_type: previewRecipient,
          accountId: picked.accountId,
          student_ids: batchIds,
          bulk_id: baseIdempotencyKey,
          bulk_offset: startIdx * perStudent,
          bulk_total: totalSelected * perStudent,
          report_params: {
            session_type: sessionType,
            start_date: startDate,
            end_date: endDate,
            student_type: studentTypeFilter,
            ...(cityFilter.trim() ? { city: cityFilter.trim() } : {})
          },
          student_notes: Object.fromEntries(batchIds.map((id) => [id, noteFor(reportNotes.notes, id).message.trim()])),
          note_only: true,
          idempotency_key: `${baseIdempotencyKey}_b${batchNumber}`,
          student_images: studentImagesMap
        };

        const res = await apiClient.post('/attendance/reports/send-notifications', payload);
        if (res.data?.success) {
          if (res.data.data?.id) jobId = res.data.data.id;
          totalSent += Number(res.data.stats?.sent || 0);
          totalFailed += Number(res.data.stats?.failed || 0);
          if (Array.isArray(res.data.results)) {
            combinedResults.push(...res.data.results);
          }
        } else {
          throw new Error(res.data?.message || 'Failed to dispatch batch notifications');
        }
      }

      if (jobId) {
        setPreviewModalOpen(false);
        alert(`Success: ${totalSelected * perStudent} report${totalSelected * perStudent > 1 ? 's' : ''} queued for WhatsApp. To follow or pause the sending, open WhatsApp → WhatsApp Message History.`);
        return;
      }
      setDeliveryResults({
        success: true,
        message: `Processed ${totalSelected * perStudent} notifications: ${totalSent} successful, ${totalFailed} failed.`,
        stats: {
          total: totalSelected * perStudent,
          sent: totalSent,
          failed: totalFailed
        },
        results: combinedResults
      });
      setPreviewModalOpen(false);
      setDeliveryStatusModalOpen(true);
    } catch (err: any) {
      alert(err.response?.data?.message || err.message || 'Error sending report notifications');
    } finally {
      setExportingStudent(null);
      setSendProgress('');
      setSendingNotifications(false);
    }
  };

  // Export CSV
  const handleExportCSV = () => {
    if (!students || students.length === 0) return;

    const headers = [
      'Student Name',
      'Student Code',
      'Type',
      'City',
      'Room Number',
      'Phone Number',
      'Parent Phone',
      'Sessions Conducted',
      'Sessions Attended',
      'Absences',
      'Late Arrivals',
      'On-Time Count',
      'Attendance Percentage',
      'Last Attendance Date'
    ];

    const rows = students.map((s) => [
      `"${s.name.replace(/"/g, '""')}"`,
      `"${s.student_code}"`,
      `"${s.is_alumni ? 'Alumni' : 'Regular'}"`,
      `"${(s.city || '').replace(/"/g, '""')}"`,
      `"${s.room_number || ''}"`,
      `"${s.phone_number || ''}"`,
      `"${s.parent_phone || ''}"`,
      s.sessions_conducted,
      s.sessions_attended,
      s.total_absences,
      s.late_arrivals,
      s.on_time_count,
      `${s.attendance_percentage}%`,
      `"${s.last_attendance_date || ''}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Attendance_Report_${sessionType}_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Month Matrix CSV
  const handleExportMatrixCSV = () => {
    if (!displayedMatrixRows || displayedMatrixRows.length === 0) return;

    const sessionHeaderNames = activeSessionKeys.map((k) => {
      const opt = sessionOptions.find((o) => o.key === k);
      return opt ? opt.label : k.toUpperCase();
    });

    const headers = [
      'Year',
      'Period',
      'Total Days',
      'Leave Days',
      ...sessionHeaderNames.flatMap((sn) => [`${sn} Conducted`, `${sn} Attended`, `${sn} %`]),
      'Overall Conducted',
      'Overall Attended',
      'Overall %'
    ];

    const rows = displayedMatrixRows.map((r) => [
      r.year,
      `"${r.period}"`,
      r.total_days,
      r.leave_days,
      ...activeSessionKeys.flatMap((k) => {
        const s = r.sessions[k] || { conducted: 0, attended: 0, percentage: 0 };
        return [s.conducted, s.attended, `${s.percentage}%`];
      }),
      r.overall_conducted,
      r.overall_attended,
      `${r.overall_percentage}%`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Month_Wise_Attendance_Matrix_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Donut chart colors: On-Time, Late, Absent, On Leave (English designer palette)
  const PIE_COLORS = ['#2A9D8F', '#E09F3E', '#E76F51', '#7B73D1'];

  const punctualityData = summary
    ? [
      { name: 'On-Time', value: summary.punctuality_breakdown.on_time },
      { name: 'Late', value: summary.punctuality_breakdown.late },
      { name: 'Absent', value: summary.punctuality_breakdown.absent },
      { name: 'On Leave', value: summary.punctuality_breakdown.leave || 0 },
    ].filter((p) => p.value > 0)
    : [];

  const selectedStudentsList = useMemo(() => {
    return students.filter((s) => selectedStudentIds.includes(s.student_id));
  }, [students, selectedStudentIds]);

  // Ensure previewStudentId points to an active selected student
  useEffect(() => {
    if (selectedStudentsList.length > 0) {
      if (!previewStudentId || !selectedStudentsList.some((s) => s.student_id === previewStudentId)) {
        setPreviewStudentId(selectedStudentsList[0].student_id);
      }
    } else {
      setPreviewStudentId(null);
    }
  }, [selectedStudentsList, previewModalOpen]);

  const currentPreviewStudent = useMemo(() => {
    if (!previewStudentId) return selectedStudentsList[0] || null;
    return selectedStudentsList.find((s) => s.student_id === previewStudentId) || selectedStudentsList[0] || null;
  }, [selectedStudentsList, previewStudentId]);

  // Reports carry only the message and / or the image. WhatsApp allows 1024 characters under a picture.
  const noteTargetId = noteScope === 'all' ? FOR_ALL : currentPreviewStudent?.student_id ?? FOR_ALL;
  const editedNote = reportNotes.notes[noteTargetId] || { image: '', message: '' };
  const previewNote = noteFor(reportNotes.notes, currentPreviewStudent?.student_id);
  const ownNoteIds = selectedStudentIds.filter((id) => hasOwnNote(reportNotes.notes, id));
  const selectedMessages = selectedStudentIds.map((id) => noteFor(reportNotes.notes, id).message);
  const tooLongCount = attachReportImage ? selectedMessages.filter((m) => m.length > 1024).length : 0;
  const emptyCount = attachReportImage ? 0 : selectedMessages.filter((m) => !m.trim()).length;
  const notesReady = reportNotes.status !== 'loading' && reportNotes.status !== 'load-failed';

  const handleWriteFor = (studentId: number) => {
    setPreviewStudentId(studentId);
    setNoteScope('one');
    noteBoxesRef.current?.scrollIntoView({ block: 'start' });
  };

  const handleClearOwnNotes = async () => {
    const n = ownNoteIds.length;
    if (!(await confirm({
      title: 'Clear saved texts',
      message: `Clear the own text of ${n} selected student${n > 1 ? 's' : ''}? The text for all students stays.`,
      confirmText: 'Clear',
      type: 'danger'
    }))) return;
    reportNotes.change(ownNoteIds, { image: '', message: '' });
  };

  const currentPreviewIndex = useMemo(() => {
    if (!currentPreviewStudent) return 0;
    const idx = selectedStudentsList.findIndex((s) => s.student_id === currentPreviewStudent.student_id);
    return idx >= 0 ? idx : 0;
  }, [selectedStudentsList, currentPreviewStudent]);

  const handlePrevStudent = () => {
    if (selectedStudentsList.length === 0) return;
    const newIdx = (currentPreviewIndex - 1 + selectedStudentsList.length) % selectedStudentsList.length;
    setPreviewStudentId(selectedStudentsList[newIdx].student_id);
  };

  const handleNextStudent = () => {
    if (selectedStudentsList.length === 0) return;
    const newIdx = (currentPreviewIndex + 1) % selectedStudentsList.length;
    setPreviewStudentId(selectedStudentsList[newIdx].student_id);
  };

  // Performance Rating calculation
  const getRatingBadge = (pct: number) => {
    if (pct >= 90) return { label: '🌟 Excellent', color: '#15803d', bg: '#dcfce7' };
    if (pct >= 75) return { label: '✓ Good Performance', color: '#047857', bg: '#ecfdf5' };
    if (pct >= 50) return { label: '⚠️ Average / Improvement Needed', color: '#b45309', bg: '#fef3c7' };
    return { label: '🚨 Needs Immediate Attention', color: '#b91c1c', bg: '#fee2e2' };
  };

  // Shared Visual Official Report Card Body (used for both live preview and per-student PNG image capture)
  const renderOfficialReportCardBody = (student: StudentDetail | null) => (
    <>
      <div className="report-card-header">
        <div className="report-card-logo-area">
          <div className="report-card-emblem">🏛️</div>
          <div className="report-card-title-group">
            <h2>Hari Saurabh Hostel</h2>
            <p>Official Attendance &amp; Punctuality Report Card</p>
          </div>
        </div>
        <div className="report-card-meta-badge">
          <span className="report-date-pill">Period: {startDate} to {endDate}</span>
          <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
            Sessions: {sessionLabel}
          </span>
        </div>
      </div>

      {student && (
        <>
          <div className="report-card-student-box">
            <div className="report-student-name-block">
              <h3 className="report-student-name">{student.name}</h3>
              <div className="report-student-code">
                Student ID / Code: <strong>{student.student_code}</strong>
              </div>
            </div>
            <div className="report-field-item">
              <span className="report-field-k">Room Number</span>
              <span className="report-field-v">Room {student.room_number || 'N/A'}</span>
            </div>
            <div className="report-field-item">
              <span className="report-field-k">Floor</span>
              <span className="report-field-v">Floor {student.floor_id || 'N/A'}</span>
            </div>
            <div className="report-field-item">
              <span className="report-field-k">Student Phone</span>
              <span className="report-field-v">{student.phone_number || '—'}</span>
            </div>
            <div className="report-field-item">
              <span className="report-field-k">Parent / Guardian Phone</span>
              <span className="report-field-v">{student.parent_phone || '—'}</span>
            </div>
            <div className="report-field-item" style={{ gridColumn: 'span 2' }}>
              <span className="report-field-k">Performance Rating</span>
              <div>
                {(() => {
                  const r = getRatingBadge(student.attendance_percentage);
                  return (
                    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '6px', background: r.bg, color: r.color, fontWeight: 700, fontSize: '0.85rem' }}>
                      {r.label} ({student.attendance_percentage}%)
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="report-card-kpi-grid">
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val">{student.sessions_conducted}</div>
              <div className="report-kpi-pill-lbl">Conducted</div>
            </div>
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val" style={{ color: '#15803d' }}>
                {student.sessions_attended}
              </div>
              <div className="report-kpi-pill-lbl">Attended</div>
            </div>
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val" style={{ color: student.total_absences > 0 ? '#b91c1c' : '#64748b' }}>
                {student.total_absences}
              </div>
              <div className="report-kpi-pill-lbl">Absences</div>
            </div>
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val" style={{ color: '#0284c7' }}>
                {student.total_leaves || 0}
              </div>
              <div className="report-kpi-pill-lbl">Leaves</div>
            </div>
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val" style={{ color: '#059669' }}>
                {student.on_time_count}
              </div>
              <div className="report-kpi-pill-lbl">On-Time</div>
            </div>
            <div className="report-kpi-pill">
              <div className="report-kpi-pill-val" style={{ color: '#b45309' }}>
                {student.late_arrivals}
              </div>
              <div className="report-kpi-pill-lbl">Late</div>
            </div>
            <div className="report-kpi-pill" style={{ background: '#eef2ff', borderColor: '#c7d2fe' }}>
              <div className="report-kpi-pill-val" style={{ color: '#4338ca' }}>
                {student.attendance_percentage}%
              </div>
              <div className="report-kpi-pill-lbl" style={{ color: '#4338ca', fontWeight: 700 }}>Attendance Rate</div>
            </div>
          </div>

          {/* Month-Wise Attendance Matrix: Render per-section tables so tables never cut off horizontally */}
          {(() => {
            const breakdownRows = getStudentBreakdown(student);
            if (breakdownRows.length === 0) {
              return (
                <div style={{ padding: '16px', background: '#f8fafc', borderRadius: '8px', textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>
                  No month-wise attendance breakdown available for the selected period.
                </div>
              );
            }

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Dedicated Table for EACH Section (so table never cuts off horizontally) */}
                {activeSessionKeys.map((sKey) => {
                  const sOpt = sessionOptions.find((o) => o.key === sKey);
                  const sName = sOpt ? sOpt.label : sKey.toUpperCase();
                  const sIcon = getSessionIcon(sKey);
                  const headerClass = getSessionHeaderClass(sKey);
                  const bgColor = getSessionBgColor(sKey);
                  const textColor = getSessionTextColor(sKey);

                  return (
                    <div key={sKey} className="report-matrix-section">
                      <div className="report-matrix-title">
                        <span style={{ fontSize: '1.05rem' }}>{sIcon}</span>
                        <span>{sName} Attendance Breakdown</span>
                      </div>
                      <div className="report-matrix-table-wrap">
                        <table className="report-matrix-table">
                          <thead>
                            <tr>
                              <th className="th-cat-year">Year</th>
                              <th className="th-cat-year">Period</th>
                              <th className="th-cat-dates">Total Days</th>
                              <th className="th-cat-dates">Leave Days</th>
                              <th className={headerClass}>Total {sName}</th>
                              <th className={headerClass}>{sName} Attended</th>
                              <th className={headerClass}>{sName} %</th>
                            </tr>
                          </thead>
                          <tbody>
                            {breakdownRows.map((row, idx) => {
                              const sData = row.sessions[sKey] || { conducted: 0, attended: 0, percentage: 0 };
                              const sPct = sData.percentage;
                              const pctColor = sPct >= 75 ? '#15803d' : sPct >= 50 ? '#d97706' : '#b91c1c';
                              return (
                                <tr key={idx}>
                                  <td style={{ fontWeight: 700, background: '#fefce8' }}>{row.year}</td>
                                  <td style={{ fontWeight: 600, background: '#fefce8' }}>{row.period}</td>
                                  <td style={{ background: '#f0f9ff' }}>{row.total_days}</td>
                                  <td style={{ background: '#f0f9ff', color: row.leave_days > 0 ? '#0284c7' : '#64748b', fontWeight: 600 }}>
                                    {row.leave_days}
                                  </td>
                                  <td style={{ background: bgColor, fontWeight: 600 }}>{sData.conducted}</td>
                                  <td style={{ background: bgColor, fontWeight: 700, color: textColor }}>{sData.attended}</td>
                                  <td style={{ background: bgColor, fontWeight: 800, color: pctColor }}>{sPct}%</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}

          {noteFor(reportNotes.notes, student.student_id).image.trim() && (
            <div style={{ background: '#fffbeb', border: '1px solid #fef3c7', padding: '10px 14px', borderRadius: '8px', fontSize: '0.825rem', color: '#92400e', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              <strong>Admin Remark:</strong> {noteFor(reportNotes.notes, student.student_id).image.trim()}
            </div>
          )}

          <div className="report-card-footer">
            <div className="report-footer-disclaimer">
              <div>This is an official system-generated attendance report from Hari Saurabh Hostel (HSH).</div>
              <div style={{ marginTop: '2px', color: '#94a3b8' }}>
                Generated on: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} • Hari Saurabh Hostel Integrated Engine
              </div>
            </div>
            <div className="report-signature-box">
              <div className="report-signature-line"></div>
              <div className="report-signature-text">Hostel Administrator / Rector</div>
            </div>
          </div>
        </>
      )}
    </>
  );

  return (
    <div className="attendance-reports-container">
      {/* Offscreen Report Card Renderer for guaranteed per-student PNG image capture */}
      {exportingStudent && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-99999px',
            top: 0,
            width: '920px',
            pointerEvents: 'none',
            zIndex: -1,
            background: '#ffffff'
          }}
        >
          <div ref={exportCardRef} className="official-report-card" style={{ width: '920px', maxWidth: '920px' }}>
            {renderOfficialReportCardBody(exportingStudent)}
          </div>
        </div>
      )}

      {/* 1. Control & Filter Panel */}
      <section className="reports-control-panel">
        <div className="control-panel-header">
          <div className="control-panel-title">
            <Sparkles size={24} style={{ color: '#4f46e5' }} />
            <div>
              <h3>Attendance Reports & Analytics</h3>
              <span>Fetch live HSH verified records for any dates with multi-session support</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className="btn-secondary"
              onClick={mainTableViewMode === 'students' ? handleExportCSV : handleExportMatrixCSV}
              disabled={students.length === 0}
              title="Download formatted CSV report"
            >
              <Download size={16} />
              <span>{mainTableViewMode === 'students' ? 'Export Student CSV' : 'Export Matrix CSV'}</span>
            </button>
          </div>
        </div>

        {/* Multi-Session Type Selector Pills */}
        <div className="filter-input-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <label>Session Type (Click multiple sessions to combine)</label>
            <div style={{ fontSize: '0.785rem', color: '#4f46e5', fontWeight: 700, background: '#eef2ff', padding: '2px 10px', borderRadius: '12px' }}>
              Selected: {sessionLabel}
            </div>
          </div>
          <div className="session-pills-row">
            {sessionOptions.map((opt) => {
              const isAll = opt.key === 'all';
              const isSelected = isAll ? selectedSessions.includes('all') : (!selectedSessions.includes('all') && selectedSessions.includes(opt.key));
              return (
                <button
                  key={opt.key}
                  type="button"
                  className={`session-pill-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => handleToggleSession(opt.key)}
                  title={isAll ? 'Select all sessions' : `Toggle ${opt.label}`}
                >
                  <span>{opt.emoji}</span>
                  <span>{opt.label}</span>
                  {isSelected && <Check size={14} style={{ marginLeft: '2px' }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Mode and Filters */}
        <div className="filters-grid">
          <div className="filter-input-group">
            <label>Date Filter Mode</label>
            <select
              className="filter-select"
              value={filterMode}
              onChange={(e) => {
                const mode = e.target.value as any;
                setFilterMode(mode);
                if (mode === 'preset') applyPresetRange('30days');
                else if (mode === 'month') handleMonthChange('last_6_months');
              }}
            >
              <option value="preset">⚡ Quick Presets (7d / 30d / 6m)</option>
              <option value="month">📅 Last 6 Months &amp; Month Selector</option>
              <option value="custom">🛠️ Custom Date Range</option>
            </select>
          </div>

          {filterMode === 'preset' && (
            <div className="filter-input-group">
              <label>Period Preset</label>
              <select
                className="filter-select"
                value={selectedPreset}
                onChange={(e) => applyPresetRange(e.target.value)}
              >
                {PRESET_DATE_RANGES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filterMode === 'month' && (
            <div className="filter-input-group">
              <label>Select Range / Month</label>
              <select
                className="filter-select"
                value={selectedMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
              >
                {(availableMonths.length > 0
                  ? availableMonths
                  : [{ value: 'last_6_months', label: '📊 All Last 6 Months (Current Date Back 6 Months)' }]
                ).map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filterMode === 'custom' && (
            <>
              <div className="filter-input-group">
                <label>Start Date</label>
                <input
                  type="date"
                  className="filter-date-input"
                  value={startDate}
                  min="2021-09-01"
                  max={maxDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="filter-input-group">
                <label>End Date</label>
                <input
                  type="date"
                  className="filter-date-input"
                  value={endDate}
                  min="2021-09-01"
                  max={maxDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="filter-input-group">
            <label>Floor Filter</label>
            <select
              className="filter-select"
              value={floorFilter}
              onChange={(e) => setFloorFilter(e.target.value)}
            >
              <option value="all">All Floors</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((f) => (
                <option key={f} value={f}>
                  Floor {f}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-input-group">
            <label>Student Type</label>
            <select
              className="filter-select"
              value={studentTypeFilter}
              onChange={(e) => setStudentTypeFilter(e.target.value as 'regular' | 'alumni' | 'both')}
            >
              <option value="regular">Regular</option>
              <option value="alumni">Alumni</option>
              <option value="both">Both (Regular &amp; Alumni)</option>
            </select>
          </div>

          <div className="filter-input-group">
            <label htmlFor="report-year-filter">Academic Year</label>
            <select
              id="report-year-filter"
              className="filter-select"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
            >
              <option value="all">All Years</option>
              {[...new Set([...availableYears, ...(yearFilter === 'all' ? [] : [yearFilter])])].map((y) => (
                <option key={y} value={y}>{yearLabel(y)}</option>
              ))}
            </select>
          </div>

          <div className="filter-input-group">
            <label>City Filter</label>
            <div className="filter-city-wrap">
              <input
                type="text"
                list="report-city-options"
                className="filter-city-input"
                placeholder="All Cities (type city name)"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
              />
              {cityFilter && (
                <button
                  type="button"
                  className="filter-city-clear"
                  onClick={() => {
                    setCityFilter('');
                    setDebouncedCityFilter('');
                  }}
                  title="Clear city filter"
                  aria-label="Clear city filter"
                >
                  <X size={14} />
                </button>
              )}
              <datalist id="report-city-options">
                {availableCities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="filter-input-group">
            <label>&nbsp;</label>
            <button
              className="generate-btn"
              onClick={() => handleGenerateReport()}
              disabled={loading || !startDate || !endDate}
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Fetching...</span>
                </>
              ) : (
                <>
                  <Calendar size={16} />
                  <span>Generate Report</span>
                </>
              )}
            </button>
          </div>
        </div>

        {collecting && (
          <div role="status" style={{ padding: '12px 16px', background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '8px', color: '#3730a3', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem' }}>
            <RefreshCw size={18} className="animate-spin" />
            <span>{collecting}</span>
          </div>
        )}
        {error && (
          <div style={{ padding: '12px 16px', background: '#fee2e2', border: '1px solid #f87171', borderRadius: '8px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.875rem' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* 2. Attendance Summary KPI Cards (Total Students & Avg. Overall Attendance Only) */}
      {summary && (
        <section className="summary-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {/* Total Students */}
          <div className="kpi-card">
            <div className="kpi-card-header">
              <span className="kpi-card-title">Total Students</span>
              <div className="kpi-icon-wrap" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                <Users size={22} />
              </div>
            </div>
            <div className="kpi-card-value">{summary.total_registered_students}</div>
            <div className="kpi-card-subtext">
              {studentTypeFilter === 'alumni'
                ? 'Alumni students'
                : studentTypeFilter === 'both'
                  ? 'Regular & alumni students'
                  : 'Active enrolled students'}
              {yearFilter !== 'all' ? ` · ${yearLabel(yearFilter)}` : ''}
              {cityFilter.trim() ? ` in ${cityFilter.trim()}` : ''}
            </div>
          </div>

          {/* Avg. Overall Attendance Percentage */}
          <div className="kpi-card">
            <div className="kpi-card-header">
              <span className="kpi-card-title">Avg. Overall Attendance</span>
              <div className="kpi-icon-wrap" style={{ background: '#f3e8ff', color: '#7e22ce' }}>
                <TrendingUp size={22} />
              </div>
            </div>
            <div className="kpi-card-value" style={{ color: summary.overall_attendance_percentage >= 75 ? '#15803d' : '#d97706' }}>
              {summary.overall_attendance_percentage}%
            </div>
            <div className="kpi-card-subtext">
              Across {summary.total_sessions_conducted} conducted session(s)
            </div>
          </div>
        </section>
      )}

      {/* 3. Interactive Charts */}
      {summary && summary.daily_trends.length > 0 && (
        <section className="charts-grid">
          {/* Daily Attendance Trend */}
          <div className="chart-card">
            <div className="chart-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4>Daily Attendance Performance ({startDate} to {endDate})</h4>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Students per day. Late students are also counted in Present.
                </span>
              </div>

              {/* Series Visibility Toggles */}
              <div className="chart-series-pills">
                {DAILY_SERIES.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    className={`chart-series-pill ${chartSeries[s.key] ? `active ${s.key}` : ''}`}
                    onClick={() => setChartSeries((p) => ({ ...p, [s.key]: !p[s.key] }))}
                    aria-pressed={chartSeries[s.key]}
                    title={`Show or hide ${s.label}`}
                  >
                    <span className="dot" style={{ background: s.color }}></span>
                    <span>{s.pill}</span>
                  </button>
                ))}
              </div>
            </div>

            <DailyAttendanceChart data={summary.daily_trends} visible={chartSeries} />
          </div>

          {/* Punctuality Breakdown Donut */}
          <div className="chart-card">
            <div className="chart-card-header">
              <h4>Punctuality Breakdown</h4>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Total attendance slots</span>
            </div>
            <div style={{ height: 260, width: '100%' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={punctualityData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {punctualityData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          entry.name === 'On-Time' ? '#2A9D8F' :
                            entry.name === 'Late' ? '#E09F3E' :
                              entry.name === 'Absent' ? '#E76F51' :
                                '#7B73D1'
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      )}

      {students.length > 0 && (
        <section className="report-recipient-tags" aria-label="Select recipients by tag">
          <strong><Tag size={16} /> Select recipients by tag</strong>
          {!reportReady && <span>Generate the current report before selecting recipients.</span>}
          {tagOptions.length ? (
            <>
              <span>Choosing tags selects students with any of them within the current filters. Review the list below before sending.</span>
              <div className="report-tag-options">
                {tagOptions.map(tag => {
                  const active = recipientTags.some(item => item.id === tag.id);
                  return (
                    <button type="button" key={tag.id} disabled={!reportReady} aria-pressed={active}
                      onClick={() => changeRecipientTags(active
                        ? recipientTags.filter(item => item.id !== tag.id)
                        : [...recipientTags, tag])}>
                      {active && '✓ '}{tag.name}
                    </button>
                  );
                })}
              </div>
              {recipientTags.length > 0 && (
                <div aria-live="polite">
                  {filteredStudents.length} matching students · {selectedStudentIds.length} selected
                  <button type="button" onClick={() => changeRecipientTags([])}>Clear tags and selection</button>
                </div>
              )}
            </>
          ) : <span>{students.every(student => Array.isArray(student.tags))
            ? 'No students in this report have tags.'
            : 'Tag selection unavailable. Update the report API and refresh.'}</span>}
        </section>
      )}

      {/* 4. Action & Bulk Notification Bar */}
      <section className="action-selection-bar">
        <div className="selection-info">
          <button className="btn-secondary" onClick={handleSelectAll}>
            {selectedStudentIds.length === filteredStudents.length && filteredStudents.length > 0 ? (
              <>
                <CheckSquare size={16} />
                <span>Deselect All</span>
              </>
            ) : (
              <>
                <Square size={16} />
                <span>Select All ({filteredStudents.length})</span>
              </>
            )}
          </button>
          <div className="select-count-badge">
            {selectedStudentIds.length} of {students.length} students selected
          </div>
        </div>

        <div className="action-buttons-group">
          {/* View Report Preview Option */}
          <button
            className="btn-secondary"
            onClick={() => handleOpenPreview('parent')}
            disabled={selectedStudentIds.length === 0}
            title="Preview attendance report card & message before sending"
          >
            <Eye size={16} />
            <span>View Report</span>
          </button>

          {/* Send to Parent */}
          <button
            className="btn-parent-notify"
            onClick={() => handleOpenPreview('parent')}
            disabled={selectedStudentIds.length === 0}
            title="Send report directly to student's parent via WhatsApp"
          >
            <Send size={16} />
            <span>Send to Parent</span>
          </button>

          {/* Send to Student */}
          <button
            className="btn-student-notify"
            onClick={() => handleOpenPreview('student')}
            disabled={selectedStudentIds.length === 0}
            title="Send report directly to student via WhatsApp & Push"
          >
            <Send size={16} />
            <span>Send to Student</span>
          </button>
        </div>
      </section>

      {/* 5. Main Screen View Switcher: Student Table vs Month-Wise Matrix */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '4px' }}>
        <div className="view-mode-tabs">
          <button
            type="button"
            className={`view-mode-tab-btn ${mainTableViewMode === 'students' ? 'active' : ''}`}
            onClick={() => setMainTableViewMode('students')}
          >
            <Users size={16} />
            <span>👥 Student-Wise Attendance Table</span>
          </button>
          <button
            type="button"
            className={`view-mode-tab-btn ${mainTableViewMode === 'month_matrix' ? 'active' : ''}`}
            onClick={() => setMainTableViewMode('month_matrix')}
          >
            <FileSpreadsheet size={16} />
            <span>📅 Month-Wise Attendance Matrix (Spreadsheet View)</span>
          </button>
        </div>

        <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
          Showing period: <strong style={{ color: '#0f172a' }}>{startDate} to {endDate}</strong> • Sessions: <strong style={{ color: '#4f46e5' }}>{sessionLabel}</strong>
        </div>
      </div>

      {/* 6A. Student-Wise Attendance Table View */}
      {mainTableViewMode === 'students' && (
        <>
          {/* Search & Filters Bar */}
          <section className="search-filter-row">
            <div className="search-box-wrap">
              <Search size={16} className="search-icon-inside" />
              <DebouncedInput
                type="text"
                className="search-input-field"
                placeholder="Search by student name, phone number, room, city, or code..."
                value={searchQuery}
                onValue={setSearchQuery}
              />
            </div>

            <div className="filter-pills-wrap">
              <button
                className={`status-pill-btn ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                All Students ({students.length})
              </button>
              <button
                className={`status-pill-btn ${statusFilter === 'present' ? 'active' : ''}`}
                onClick={() => setStatusFilter('present')}
              >
                Present (≥1)
              </button>
              <button
                className={`status-pill-btn ${statusFilter === 'absent' ? 'active' : ''}`}
                onClick={() => setStatusFilter('absent')}
              >
                Absent (0)
              </button>
              <button
                className={`status-pill-btn ${statusFilter === 'late' ? 'active' : ''}`}
                onClick={() => setStatusFilter('late')}
              >
                Late Arrivals
              </button>
              <button
                className={`status-pill-btn ${statusFilter === 'low' ? 'active' : ''}`}
                onClick={() => setStatusFilter('low')}
              >
                Low Attendance (&lt;75%)
              </button>
              <button
                className={`status-pill-btn ${statusFilter === 'leave' ? 'active' : ''}`}
                onClick={() => setStatusFilter('leave')}
              >
                On Leave
              </button>
            </div>

            <select
              className="filter-select"
              style={{ width: 'auto', minWidth: '180px' }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
            >
              <option value="pct_desc">Attendance % (High to Low)</option>
              <option value="pct_asc">Attendance % (Low to High)</option>
              <option value="name_asc">Student Name (A - Z)</option>
              <option value="name_desc">Student Name (Z - A)</option>
              <option value="room_asc">Room Number (Ascending)</option>
              <option value="late_desc">Late Arrivals (Highest First)</option>
            </select>
          </section>

          <section className="table-card">
            <div className="table-responsive">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.length === filteredStudents.length && filteredStudents.length > 0}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th>Student</th>
                    <th>Room</th>
                    <th>Phone Number</th>
                    <th style={{ textAlign: 'center' }}>Conducted</th>
                    <th style={{ textAlign: 'center' }}>Attended</th>
                    <th style={{ textAlign: 'center' }}>Absent</th>
                    <th style={{ textAlign: 'center' }}>Late</th>
                    <th style={{ textAlign: 'center' }}>On-Time</th>
                    <th style={{ textAlign: 'center' }}>Attendance %</th>
                    <th>Last Attendance</th>
                    <th style={{ textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && students.length === 0 ? (
                    <tr>
                      <td colSpan={12} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                        <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 12px' }} />
                        <div>Loading attendance data for selected period...</div>
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={12} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                        No students match your selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((stu) => {
                      const isSelected = selectedStudentIds.includes(stu.student_id);
                      const pct = stu.attendance_percentage;
                      let badgeClass = 'pct-badge-high';
                      if (pct < 50) badgeClass = 'pct-badge-low';
                      else if (pct < 75) badgeClass = 'pct-badge-mid';

                      return (
                        <tr key={stu.student_id} style={isSelected ? { background: '#f8fafc' } : {}}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleStudent(stu.student_id)}
                            />
                          </td>
                          <td>
                            <div className="student-info-cell">
                              <div className="student-avatar">
                                {stu.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="student-name-text">
                                  {stu.name}
                                  {stu.is_alumni && (
                                    <span className="student-type-badge alumni">Alumni</span>
                                  )}
                                </div>
                                <div className="student-code-text">
                                  Code: {stu.student_code}
                                  {stu.city ? ` • ${stu.city}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600 }}>{stu.room_number || 'N/A'}</span>
                          </td>
                          <td>
                            <div style={{ fontSize: '0.825rem' }}>{stu.phone_number || '—'}</div>
                            {stu.parent_phone && (
                              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Parent: {stu.parent_phone}</div>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{stu.sessions_conducted}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: '#15803d' }}>
                            {stu.sessions_attended}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600, color: stu.total_absences > 0 ? '#b91c1c' : '#64748b' }}>
                            {stu.total_absences}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {stu.late_arrivals > 0 ? (
                              <span style={{ padding: '2px 8px', borderRadius: '4px', background: '#fef3c7', color: '#b45309', fontWeight: 700 }}>
                                {stu.late_arrivals}
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>0</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600, color: '#059669' }}>
                            {stu.on_time_count}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`pct-badge ${badgeClass}`}>{pct}%</span>
                          </td>
                          <td>
                            {stu.last_attendance_date ? (
                              <div style={{ fontSize: '0.8rem' }}>
                                <div>{stu.last_attendance_date}</div>
                                {stu.last_attendance_time && (
                                  <div style={{ color: '#64748b', fontSize: '0.75rem' }}>{stu.last_attendance_time}</div>
                                )}
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Never</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'inline-flex', gap: '6px' }}>
                              <button
                                className="btn-secondary"
                                style={{ height: '30px', padding: '0 8px', fontSize: '0.75rem', background: '#eef2ff', borderColor: '#c7d2fe', color: '#4338ca', fontWeight: 600 }}
                                onClick={() => handleViewStudentReport(stu)}
                                title="View official attendance report card"
                              >
                                <Eye size={14} />
                                <span>View Report</span>
                              </button>
                              <button
                                className="btn-secondary"
                                style={{ height: '30px', padding: '0 8px', fontSize: '0.75rem' }}
                                onClick={() => setHistoryModalStudent(stu)}
                                title="View student session history"
                              >
                                <History size={14} />
                                <span>History</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* 6B. Month-Wise Attendance Matrix (Spreadsheet View matching Images 2 & 3) */}
      {mainTableViewMode === 'month_matrix' && (
        <section className="table-card" style={{ padding: '20px' }}>
          {/* Header Controls with Dark Pills matching User's Uploaded Screenshot */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              {/* fullName filter pill */}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#0f172a', color: '#ffffff', padding: '6px 16px', borderRadius: '9999px', fontSize: '0.825rem', fontWeight: 600, boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }}>
                <Filter size={14} style={{ color: '#94a3b8' }} />
                <span>fullName</span>
                <select
                  style={{ background: 'transparent', color: '#ffffff', border: 'none', outline: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '0.825rem' }}
                  value={matrixStudentFilter}
                  onChange={(e) => setMatrixStudentFilter(e.target.value)}
                >
                  <option value="all" style={{ color: '#0f172a' }}>
                    {matrixRoomFilter === 'all' ? 'All (Hostel-Wide Aggregate)' : `All in Room ${matrixRoomFilter}`}
                  </option>
                  {matrixStudentOptions.map((s) => (
                    <option key={s.student_id} value={s.name} style={{ color: '#0f172a' }}>
                      {s.name} (Room {s.room_number || 'N/A'})
                    </option>
                  ))}
                </select>
              </div>

              {/* room filter pill */}
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: '#0f172a', color: '#ffffff', padding: '6px 16px', borderRadius: '9999px', fontSize: '0.825rem', fontWeight: 600, boxShadow: '0 2px 6px rgba(0,0,0,0.1)' }}>
                <Home size={14} style={{ color: '#94a3b8' }} />
                <span>room</span>
                <select
                  style={{ background: 'transparent', color: '#ffffff', border: 'none', outline: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '0.825rem' }}
                  value={matrixRoomFilter}
                  onChange={(e) => {
                    const room = e.target.value;
                    setMatrixRoomFilter(room);
                    // A student from another room would hide the room's results.
                    if (room !== 'all' && matrixStudentFilter !== 'all'
                      && !students.some((s) => (s.name === matrixStudentFilter || String(s.student_id) === matrixStudentFilter) && String(s.room_number) === room)) {
                      setMatrixStudentFilter('all');
                    }
                  }}
                >
                  <option value="all" style={{ color: '#0f172a' }}>All</option>
                  {availableRooms.map((r) => (
                    <option key={r} value={r} style={{ color: '#0f172a' }}>
                      Room {r}
                    </option>
                  ))}
                </select>
              </div>

              {(matrixStudentFilter !== 'all' || matrixRoomFilter !== 'all') && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ height: '32px', padding: '0 10px', fontSize: '0.75rem' }}
                  onClick={() => {
                    setMatrixStudentFilter('all');
                    setMatrixRoomFilter('all');
                  }}
                >
                  Reset Filters
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <button
                  type="button"
                  onClick={() => setMatrixLayoutMode('stacked')}
                  style={{
                    padding: '5px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: 'none',
                    background: matrixLayoutMode === 'stacked' ? '#4f46e5' : 'transparent',
                    color: matrixLayoutMode === 'stacked' ? '#ffffff' : '#475569',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  📋 Per-Section Tables
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixLayoutMode('combined')}
                  style={{
                    padding: '5px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    borderRadius: '6px',
                    border: 'none',
                    background: matrixLayoutMode === 'combined' ? '#4f46e5' : 'transparent',
                    color: matrixLayoutMode === 'combined' ? '#ffffff' : '#475569',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  📊 Combined Sheet
                </button>
              </div>

              <button className="btn-secondary" onClick={handleExportMatrixCSV} title="Export spreadsheet to CSV">
                <Download size={14} />
                <span>Export Matrix CSV</span>
              </button>
            </div>
          </div>

          {/* Month-Wise Matrix Tables: Per-Section Stacked View (Default) vs Combined Matrix View */}
          {matrixLayoutMode === 'stacked' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Individual Section Tables (All dynamic live + one-day sessions) */}
              {activeSessionKeys.map((sKey) => {
                const sOpt = sessionOptions.find((o) => o.key === sKey);
                const sName = sOpt ? sOpt.label : sKey.toUpperCase();
                const sIcon = getSessionIcon(sKey);
                const headerClass = getSessionHeaderClass(sKey);
                const bgColor = getSessionBgColor(sKey);
                const textColor = getSessionTextColor(sKey);

                return (
                  <div key={sKey} className="report-matrix-section">
                    <div className="report-matrix-title">
                      <span style={{ fontSize: '1.05rem' }}>{sIcon}</span>
                      <span>{sName} Attendance Breakdown</span>
                    </div>
                    <div className="report-matrix-table-wrap">
                      <table className="report-matrix-table">
                        <thead>
                          <tr>
                            <th className="th-cat-year">Year</th>
                            <th className="th-cat-year">Period</th>
                            <th className="th-cat-dates">Total Days</th>
                            <th className="th-cat-dates">Leave Days</th>
                            <th className={headerClass}>Total {sName}</th>
                            <th className={headerClass}>{sName} Attended</th>
                            <th className={headerClass}>{sName} %</th>
                          </tr>
                        </thead>
                        <tbody>
                          {displayedMatrixRows.length === 0 ? (
                            <tr>
                              <td colSpan={7} style={{ padding: '24px', color: '#64748b' }}>
                                No attendance records found for {sName}.
                              </td>
                            </tr>
                          ) : (
                            displayedMatrixRows.map((row, idx) => {
                              const sData = row.sessions[sKey] || { conducted: 0, attended: 0, percentage: 0 };
                              const sPct = sData.percentage;
                              const pctColor = sPct >= 75 ? '#15803d' : sPct >= 50 ? '#d97706' : '#b91c1c';
                              return (
                                <tr key={idx}>
                                  <td style={{ fontWeight: 700, background: '#fefce8' }}>{row.year}</td>
                                  <td style={{ fontWeight: 600, background: '#fefce8' }}>{row.period}</td>
                                  <td style={{ background: '#f0f9ff' }}>{row.total_days.toLocaleString()}</td>
                                  <td style={{ background: '#f0f9ff', color: row.leave_days > 0 ? '#0284c7' : '#64748b', fontWeight: 600 }}>
                                    {row.leave_days.toLocaleString()}
                                  </td>
                                  <td style={{ background: bgColor, fontWeight: 600 }}>{sData.conducted.toLocaleString()}</td>
                                  <td style={{ background: bgColor, fontWeight: 700, color: textColor }}>{sData.attended.toLocaleString()}</td>
                                  <td style={{ background: bgColor, fontWeight: 800, color: pctColor }}>{sPct}%</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                        {displayedMatrixRows.length > 0 && (
                          <tfoot>
                            <tr>
                              <td colSpan={2} style={{ textAlign: 'right', fontWeight: 800 }}>TOTAL / AVERAGE</td>
                              <td style={{ fontWeight: 800 }}>
                                {displayedMatrixRows.reduce((acc, r) => acc + r.total_days, 0).toLocaleString()}
                              </td>
                              <td style={{ fontWeight: 800, color: '#0284c7' }}>
                                {displayedMatrixRows.reduce((acc, r) => acc + r.leave_days, 0).toLocaleString()}
                              </td>
                              <td style={{ fontWeight: 800 }}>
                                {displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.conducted || 0), 0).toLocaleString()}
                              </td>
                              <td style={{ fontWeight: 800, color: textColor }}>
                                {displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.attended || 0), 0).toLocaleString()}
                              </td>
                              <td style={{ fontWeight: 800 }}>
                                {(() => {
                                  const totalCond = displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.conducted || 0), 0);
                                  const totalAtt = displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.attended || 0), 0);
                                  return totalCond > 0 ? Math.round((totalAtt / totalCond) * 100) : 0;
                                })()}%
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Month-Wise Matrix Spreadsheet Table */
            <div className="report-matrix-table-wrap">
              <table className="report-matrix-table">
                <thead>
                  {/* Header Category Row matching User's Color-Coded Sheet */}
                  <tr>
                    <th className="th-cat-year" colSpan={1}>Year</th>
                    <th className="th-cat-year" colSpan={1}>Period</th>
                    <th className="th-cat-dates" colSpan={2}>Dates</th>
                    {activeSessionKeys.map((sKey) => {
                      const sOpt = sessionOptions.find((o) => o.key === sKey);
                      const sName = sOpt ? sOpt.label : sKey.toUpperCase();
                      if (sKey === 'aarti') {
                        return (
                          <React.Fragment key={sKey}>
                            <th className="th-cat-aarti">AartiAttendance</th>
                            <th className="th-cat-aarti">AartiPercentage</th>
                          </React.Fragment>
                        );
                      }
                      if (sKey === 'sabha') {
                        return (
                          <React.Fragment key={sKey}>
                            <th className="th-cat-sabha">Sabhas</th>
                            <th className="th-cat-sabha">SabhaAttendance</th>
                            <th className="th-cat-sabha">SabhaPercentage</th>
                          </React.Fragment>
                        );
                      }
                      return (
                        <React.Fragment key={sKey}>
                          <th className={getSessionHeaderClass(sKey)}>{sName} Conducted</th>
                          <th className={getSessionHeaderClass(sKey)}>{sName} Attended</th>
                          <th className={getSessionHeaderClass(sKey)}>{sName} %</th>
                        </React.Fragment>
                      );
                    })}
                    <th className="th-cat-year" colSpan={2}>Overall Attendance</th>
                  </tr>

                  {/* Sub-Header Column Labels */}
                  <tr>
                    <th className="th-cat-year">Year</th>
                    <th className="th-cat-year">Period</th>
                    <th className="th-cat-dates">Total Days</th>
                    <th className="th-cat-dates">Leave Days</th>
                    {activeSessionKeys.map((sKey) => {
                      const sOpt = sessionOptions.find((o) => o.key === sKey);
                      const sName = sOpt ? sOpt.label : sKey.toUpperCase();
                      if (sKey === 'aarti') {
                        return (
                          <React.Fragment key={sKey}>
                            <th className="th-cat-aarti">Aarti Attended</th>
                            <th className="th-cat-aarti">Aarti %</th>
                          </React.Fragment>
                        );
                      }
                      if (sKey === 'sabha') {
                        return (
                          <React.Fragment key={sKey}>
                            <th className="th-cat-sabha">Total Sabha</th>
                            <th className="th-cat-sabha">Attended Sabha</th>
                            <th className="th-cat-sabha">Sabha %</th>
                          </React.Fragment>
                        );
                      }
                      return (
                        <React.Fragment key={sKey}>
                          <th className={getSessionHeaderClass(sKey)}>Total {sName}</th>
                          <th className={getSessionHeaderClass(sKey)}>Attended</th>
                          <th className={getSessionHeaderClass(sKey)}>{sName} %</th>
                        </React.Fragment>
                      );
                    })}
                    <th className="th-cat-year">Conducted</th>
                    <th className="th-cat-year">Overall %</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedMatrixRows.length === 0 ? (
                    <tr>
                      <td colSpan={6 + activeSessionKeys.length * 3} style={{ padding: '36px', color: '#64748b' }}>
                        No month-wise attendance data found for the selected period.
                      </td>
                    </tr>
                  ) : (
                    displayedMatrixRows.map((row, idx) => (
                      <tr key={idx}>
                        <td style={{ fontWeight: 700, background: '#fefce8' }}>{row.year}</td>
                        <td style={{ fontWeight: 600, background: '#fefce8' }}>{row.period}</td>
                        <td style={{ background: '#f0f9ff' }}>{row.total_days.toLocaleString()}</td>
                        <td style={{ background: '#f0f9ff', color: row.leave_days > 0 ? '#0284c7' : '#64748b', fontWeight: 600 }}>
                          {row.leave_days.toLocaleString()}
                        </td>
                        {activeSessionKeys.map((sKey) => {
                          const sData = row.sessions[sKey] || { conducted: 0, attended: 0, percentage: 0 };
                          const sPct = sData.percentage;
                          const pctColor = sPct >= 75 ? '#15803d' : sPct >= 50 ? '#d97706' : '#b91c1c';

                          if (sKey === 'aarti') {
                            return (
                              <React.Fragment key={sKey}>
                                <td style={{ background: '#fffbeb', fontWeight: 700, color: '#9a3412' }}>
                                  {sData.attended.toLocaleString()}
                                </td>
                                <td style={{ background: '#fffbeb', fontWeight: 800, color: pctColor }}>
                                  {sPct}%
                                </td>
                              </React.Fragment>
                            );
                          }

                          if (sKey === 'sabha') {
                            return (
                              <React.Fragment key={sKey}>
                                <td style={{ background: '#f0fdf4' }}>{sData.conducted.toLocaleString()}</td>
                                <td style={{ background: '#f0fdf4', fontWeight: 700, color: '#166534' }}>
                                  {sData.attended.toLocaleString()}
                                </td>
                                <td style={{ background: '#f0fdf4', fontWeight: 800, color: pctColor }}>
                                  {sPct}%
                                </td>
                              </React.Fragment>
                            );
                          }

                          return (
                            <React.Fragment key={sKey}>
                              <td style={{ background: '#faf5ff' }}>{sData.conducted.toLocaleString()}</td>
                              <td style={{ background: '#faf5ff', fontWeight: 700, color: '#6b21a8' }}>
                                {sData.attended.toLocaleString()}
                              </td>
                              <td style={{ background: '#faf5ff', fontWeight: 800, color: pctColor }}>
                                {sPct}%
                              </td>
                            </React.Fragment>
                          );
                        })}
                        <td style={{ fontWeight: 600, background: '#f8fafc' }}>
                          {row.overall_conducted.toLocaleString()}
                        </td>
                        <td style={{ fontWeight: 800, color: row.overall_percentage >= 75 ? '#15803d' : '#d97706', background: '#f8fafc' }}>
                          {row.overall_percentage}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {displayedMatrixRows.length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={2} style={{ textAlign: 'right', fontWeight: 800 }}>TOTAL / AVERAGE</td>
                      <td style={{ fontWeight: 800 }}>
                        {displayedMatrixRows.reduce((acc, r) => acc + r.total_days, 0).toLocaleString()}
                      </td>
                      <td style={{ fontWeight: 800, color: '#0284c7' }}>
                        {displayedMatrixRows.reduce((acc, r) => acc + r.leave_days, 0).toLocaleString()}
                      </td>
                      {activeSessionKeys.map((sKey) => {
                        const totalAtt = displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.attended || 0), 0);
                        const totalCond = displayedMatrixRows.reduce((acc, r) => acc + (r.sessions[sKey]?.conducted || 0), 0);
                        const avgPct = totalCond > 0 ? Math.round((totalAtt / totalCond) * 100) : 0;

                        if (sKey === 'aarti') {
                          return (
                            <React.Fragment key={sKey}>
                              <td style={{ fontWeight: 800, color: '#9a3412' }}>{totalAtt.toLocaleString()}</td>
                              <td style={{ fontWeight: 800 }}>{avgPct}%</td>
                            </React.Fragment>
                          );
                        }
                        if (sKey === 'sabha') {
                          return (
                            <React.Fragment key={sKey}>
                              <td style={{ fontWeight: 800 }}>{totalCond.toLocaleString()}</td>
                              <td style={{ fontWeight: 800, color: '#166534' }}>{totalAtt.toLocaleString()}</td>
                              <td style={{ fontWeight: 800 }}>{avgPct}%</td>
                            </React.Fragment>
                          );
                        }
                        return (
                          <React.Fragment key={sKey}>
                            <td style={{ fontWeight: 800 }}>{totalCond.toLocaleString()}</td>
                            <td style={{ fontWeight: 800, color: '#6b21a8' }}>{totalAtt.toLocaleString()}</td>
                            <td style={{ fontWeight: 800 }}>{avgPct}%</td>
                          </React.Fragment>
                        );
                      })}
                      <td style={{ fontWeight: 800 }}>
                        {displayedMatrixRows.reduce((acc, r) => acc + r.overall_conducted, 0).toLocaleString()}
                      </td>
                      <td style={{ fontWeight: 800, color: '#4f46e5' }}>
                        {(() => {
                          const allCond = displayedMatrixRows.reduce((acc, r) => acc + r.overall_conducted, 0);
                          const allAtt = displayedMatrixRows.reduce((acc, r) => acc + r.overall_attended, 0);
                          return allCond > 0 ? Math.round((allAtt / allCond) * 100) : 0;
                        })()}%
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </section>
      )}

      {/* 7. Dedicated View Report & Pre-Send Preview Modal (Report Card & Image & Template) */}
      {previewModalOpen &&
        createPortal(
          <div className="modal-overlay" onClick={closePreview}>
            <div className="modal-content" style={{ maxWidth: '1000px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Eye size={22} style={{ color: '#4f46e5' }} />
                  <div>
                    <h3>Attendance Report & Notification Center</h3>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Official visual report card preview, image export & dispatch options
                    </span>
                  </div>
                </div>
                <button className="modal-close-btn" onClick={closePreview} disabled={sendingNotifications}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Target recipients: one or both */}
                <div role="group" aria-label="Send to" style={{ display: 'flex', gap: '16px', background: '#f8fafc', padding: '14px 18px', borderRadius: '12px', border: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={sendTo.parent}
                      onChange={(e) => setSendTo((prev) => ({ ...prev, parent: e.target.checked }))}
                    />
                    <span>👨‍👩‍👧 Send to Parent (Dispatches to Parent / Father Phone)</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={sendTo.student}
                      onChange={(e) => setSendTo((prev) => ({ ...prev, student: e.target.checked }))}
                    />
                    <span>📱 Send to Student (Dispatches to Student Mobile & Push)</span>
                  </label>
                  {noRecipient && (
                    <span role="alert" style={{ color: '#b91c1c', fontWeight: 600, fontSize: '0.8rem', width: '100%' }}>
                      Select parent, student or both.
                    </span>
                  )}
                </div>

                {/* Scope Summary Pills */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  <div style={{ background: '#e0e7ff', padding: '10px 14px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#4338ca', fontWeight: 700 }}>SELECTED RECIPIENTS</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1e1b4b' }}>
                      {selectedStudentIds.length} Students
                      {recipientTags.length > 0 && (
                        <div style={{ fontSize: '0.85rem' }}>Matching any of {recipientTags.map(tag => tag.name).join(', ')}</div>
                      )}
                    </div>
                  </div>
                  <div style={{ background: '#ecfdf5', padding: '10px 14px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#047857', fontWeight: 700 }}>DATE PERIOD</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#064e3b' }}>
                      {startDate} to {endDate}
                    </div>
                  </div>
                  <div style={{ background: '#fef3c7', padding: '10px 14px', borderRadius: '8px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#b45309', fontWeight: 700 }}>SESSION CATEGORY</div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#78350f' }}>
                      {sessionLabel}
                    </div>
                  </div>
                </div>

                {/* Main Modal Tab Navigation: Report Card vs WhatsApp Text */}
                <div className="preview-main-tabs">
                  <button
                    type="button"
                    className={`preview-tab-btn ${activePreviewTab === 'report_card' ? 'active' : ''}`}
                    onClick={() => setActivePreviewTab('report_card')}
                  >
                    <Layers size={16} />
                    <span>📊 Official Attendance Report Card & Image</span>
                  </button>
                  <button
                    type="button"
                    className={`preview-tab-btn ${activePreviewTab === 'message_text' ? 'active' : ''}`}
                    onClick={() => setActivePreviewTab('message_text')}
                  >
                    <FileText size={16} />
                    <span>💬 WhatsApp Notification Message Preview</span>
                  </button>
                </div>

                {/* ========================================================= */}
                {/* TAB 1: OFFICIAL REPORT CARD PREVIEW & IMAGE EXPORT */}
                {/* ========================================================= */}
                {activePreviewTab === 'report_card' && (
                  <div>
                    {/* Student Selector Toolbar */}
                    {selectedStudentsList.length > 0 && (
                      <div className="report-card-toolbar">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Users size={16} style={{ color: '#4f46e5' }} />
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>
                            Previewing Student:
                          </span>
                          <select
                            className="student-preview-select"
                            value={previewStudentId || ''}
                            onChange={(e) => setPreviewStudentId(Number(e.target.value))}
                            style={{ minWidth: '240px' }}
                          >
                            {selectedStudentsList.map((stu) => (
                              <option key={stu.student_id} value={stu.student_id}>
                                {stu.name} — Room {stu.room_number || 'N/A'} ({stu.attendance_percentage}%)
                              </option>
                            ))}
                          </select>

                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              className="student-preview-nav-btn"
                              onClick={handlePrevStudent}
                              disabled={selectedStudentsList.length <= 1}
                              title="Previous student"
                            >
                              <ChevronLeft size={13} />
                              <span>Prev</span>
                            </button>
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', padding: '0 4px' }}>
                              {currentPreviewIndex + 1} / {selectedStudentsList.length}
                            </span>
                            <button
                              type="button"
                              className="student-preview-nav-btn"
                              onClick={handleNextStudent}
                              disabled={selectedStudentsList.length <= 1}
                              title="Next student"
                            >
                              <span>Next</span>
                              <ChevronRight size={13} />
                            </button>
                          </div>
                        </div>

                        {/* Image Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn-card-action btn-download-img"
                            onClick={handleDownloadReportImage}
                            disabled={isExportingImage}
                            title="Download crisp report card PNG image"
                          >
                            <Download size={14} />
                            <span>Download PNG</span>
                          </button>
                          <button
                            type="button"
                            className="btn-card-action btn-copy-img"
                            onClick={handleCopyReportImage}
                            disabled={isExportingImage}
                            title="Copy visual report card image to clipboard"
                          >
                            <Copy size={14} />
                            <span>Copy Image</span>
                          </button>
                          <button
                            type="button"
                            className="btn-card-action btn-copy-img"
                            onClick={handlePrintReport}
                            title="Print this official report"
                          >
                            <Printer size={14} />
                            <span>Print</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Official Report Card (Wrapped for display & html2canvas export) */}
                    <div ref={reportCardRef} className="official-report-card">
                      {renderOfficialReportCardBody(currentPreviewStudent)}
                    </div>
                  </div>
                )}

                {/* ========================================================= */}
                {/* TAB 2: WHATSAPP MESSAGE TEXT TEMPLATE PREVIEW & EDITOR */}
                {/* ========================================================= */}
                {activePreviewTab === 'message_text' && (
                  <div>
                    <div className="template-section-header">
                      <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#334155' }}>
                        WhatsApp message{currentPreviewStudent ? ` for ${currentPreviewStudent.name}` : ''}:
                      </div>
                      <div className="template-editor-tabs">
                        <button
                          type="button"
                          className={`template-tab-btn ${!isEditingTemplate ? 'active' : ''}`}
                          onClick={() => setIsEditingTemplate(false)}
                        >
                          <Eye size={13} />
                          <span>Live Preview</span>
                        </button>
                        <button
                          type="button"
                          className={`template-tab-btn ${isEditingTemplate ? 'active' : ''}`}
                          onClick={() => setIsEditingTemplate(true)}
                        >
                          <Edit3 size={13} />
                          <span>Mobile App Template</span>
                        </button>
                      </div>
                    </div>

                    {saveSuccessMessage && (
                      <div className="save-success-banner" style={{ marginBottom: '10px' }}>
                        <Check size={16} />
                        <span>{saveSuccessMessage}</span>
                      </div>
                    )}

                    {!isEditingTemplate ? (
                      <>
                        <div className="message-preview-card">
                          {previewNote.message.trim() || (attachReportImage
                            ? 'No message written: only the report image is sent.'
                            : 'Nothing to send. Write a message or attach the report image.')}
                        </div>
                      </>
                    ) : (
                      /* Interactive Template Editor Box */
                      <div className="template-editor-box">
                        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          This {previewRecipient === 'student' ? 'student' : 'parent'} template is used for reports sent from the mobile app. Reports sent from this page contain only your message and the image. Click any dynamic tag to insert it at your cursor. Saving updates it for everyone.
                        </div>

                        <div>
                          <div className="variable-pills-label" style={{ marginBottom: '4px' }}>
                            Click tag to insert at cursor:
                          </div>
                          <div className="variable-pills-container">
                            {TEMPLATE_VARIABLES.map((v) => (
                              <button
                                key={v.tag}
                                type="button"
                                className="variable-pill-btn"
                                onClick={() => handleInsertVariable(v.tag)}
                                title={`Insert ${v.label}`}
                              >
                                + {v.tag}
                              </button>
                            ))}
                          </div>
                        </div>

                        <textarea
                          ref={textareaRef}
                          className="template-textarea"
                          value={activeTemplateText}
                          onChange={(e) => setActiveTemplateText(e.target.value)}
                          rows={10}
                          placeholder="Compose attendance report notification template..."
                        />

                        <div className="template-editor-actions">
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn-save-template"
                              onClick={handleSaveTemplate}
                              disabled={isSavingTemplate}
                            >
                              {isSavingTemplate ? (
                                <>
                                  <RefreshCw size={14} className="animate-spin" />
                                  <span>Saving...</span>
                                </>
                              ) : (
                                <>
                                  <Save size={14} />
                                  <span>Save Template</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ height: '34px', fontSize: '0.8rem' }}
                              onClick={handleResetTemplate}
                              title="Reset to default format"
                            >
                              <RotateCcw size={14} />
                              <span>Reset to Default</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ height: '34px', fontSize: '0.8rem' }}
                            onClick={() => {
                              const key = previewRecipient === 'student' ? 'student_report' : 'parent_report';
                              setActiveTemplateText(templates[key] || DEFAULT_PARENT_TEMPLATE);
                              setIsEditingTemplate(false);
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Pre-Send Attachment Option (Always visible on both tabs) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', background: '#f8fafc', padding: '12px 16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem', color: '#0f172a' }}>
                    <input
                      type="checkbox"
                      checked={attachReportImage}
                      onChange={(e) => setAttachReportImage(e.target.checked)}
                    />
                    <span>🖼️ Attach Personalized Report Card Image (PNG) with WhatsApp Notification</span>
                  </label>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Each student/parent receives their own individual visual PNG report card
                  </span>
                </div>

                {/* Who the two texts below are for */}
                <div ref={noteBoxesRef} style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#f8fafc', padding: '12px 16px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>Write text for:</span>
                    <div className="template-editor-tabs" role="group" aria-label="Write text for">
                      <button type="button" aria-pressed={noteScope === 'all'} className={`template-tab-btn ${noteScope === 'all' ? 'active' : ''}`} onClick={() => setNoteScope('all')}>
                        <Users size={13} />
                        <span>All students</span>
                      </button>
                      <button type="button" aria-pressed={noteScope === 'one'} className={`template-tab-btn ${noteScope === 'one' ? 'active' : ''}`} onClick={() => setNoteScope('one')}>
                        <Edit3 size={13} />
                        <span>One student</span>
                      </button>
                    </div>
                    {noteScope === 'one' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', minWidth: 0 }}>
                        <select
                          className="student-preview-select"
                          aria-label="Student to write for"
                          style={{ maxWidth: '100%' }}
                          value={currentPreviewStudent?.student_id || ''}
                          onChange={(e) => setPreviewStudentId(Number(e.target.value))}
                        >
                          {selectedStudentsList.map((stu) => (
                            <option key={stu.student_id} value={stu.student_id}>
                              {hasOwnNote(reportNotes.notes, stu.student_id) ? '✓ ' : ''}{stu.name} — Room {stu.room_number || 'N/A'}
                            </option>
                          ))}
                        </select>
                        <button type="button" className="student-preview-nav-btn" onClick={handlePrevStudent} disabled={selectedStudentsList.length <= 1}>
                          <ChevronLeft size={13} />
                          <span>Prev</span>
                        </button>
                        <button type="button" className="student-preview-nav-btn" onClick={handleNextStudent} disabled={selectedStudentsList.length <= 1}>
                          <span>Next</span>
                          <ChevronRight size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '0.75rem', color: '#64748b' }}>
                    <span>
                      {noteScope === 'one'
                        ? 'Only this student gets this text. A box left empty uses the text for all students.'
                        : 'Every student gets this text, unless they have their own.'}
                      {ownNoteIds.length > 0 && ` ${ownNoteIds.length} of ${selectedStudentIds.length} selected ${ownNoteIds.length > 1 ? 'have' : 'has'} their own text. `}
                      {ownNoteIds.length > 0 && (
                        <button type="button" onClick={handleClearOwnNotes} style={{ background: 'none', border: 'none', color: '#b91c1c', fontWeight: 600, fontSize: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                          Clear own texts
                        </button>
                      )}
                    </span>
                    <span role="status" style={{ fontWeight: 600, color: reportNotes.status === 'saved' ? '#15803d' : reportNotes.status.endsWith('failed') ? '#b91c1c' : '#64748b' }}>
                      {{
                        loading: 'Loading saved text...',
                        'load-failed': 'Could not load the saved text.',
                        saving: 'Saving...',
                        'save-failed': 'Not saved on the server yet. Kept in this browser.',
                        saved: '✓ Saved. It stays after a refresh.'
                      }[reportNotes.status]}
                      {reportNotes.status.endsWith('failed') && (
                        <button type="button" onClick={() => void (reportNotes.status === 'load-failed' ? reportNotes.reload() : reportNotes.save())} style={{ background: 'none', border: 'none', color: '#4338ca', fontWeight: 700, fontSize: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                          Try again
                        </button>
                      )}
                    </span>
                  </div>
                </div>

                {/* Text printed inside the report card image */}
                <div className="filter-input-group">
                  <label htmlFor="report-image-note">Text inside the image (optional)</label>
                  <textarea
                    id="report-image-note"
                    className="template-textarea"
                    style={{ minHeight: '120px', fontFamily: 'inherit', fontSize: '0.95rem' }}
                    maxLength={1000}
                    disabled={!attachReportImage || !notesReady}
                    aria-describedby="report-image-note-help"
                    placeholder={noteScope === 'one' && reportNotes.notes[FOR_ALL]?.image.trim()
                      ? `Empty: uses the text for all students:\n\n${reportNotes.notes[FOR_ALL].image}`
                      : 'This text is printed on the report card image, as Admin Remark.'}
                    value={editedNote.image}
                    onChange={(e) => reportNotes.change([noteTargetId], { image: e.target.value })}
                  />
                  <span id="report-image-note-help" style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    {attachReportImage
                      ? `Shown only inside the image, not in the WhatsApp message. ${editedNote.image.length}/1000`
                      : 'Not used: the report image is not attached.'}
                  </span>
                </div>

                {/* WhatsApp message, outside the image */}
                <div className="filter-input-group">
                  <label htmlFor="report-note">WhatsApp message outside the image (optional)</label>
                  <textarea
                    id="report-note"
                    className="template-textarea"
                    style={{ minHeight: '220px', fontFamily: 'inherit', fontSize: '0.95rem' }}
                    maxLength={attachReportImage ? 1024 : 4000}
                    disabled={!notesReady}
                    aria-describedby="report-note-help"
                    placeholder={noteScope === 'one' && reportNotes.notes[FOR_ALL]?.message.trim()
                      ? `Empty: uses the text for all students:\n\n${reportNotes.notes[FOR_ALL].message}`
                      : 'Write your message here. Press Enter for a new line or paragraph.\n\nLeave empty to send only the report image.'}
                    value={editedNote.message}
                    onChange={(e) => reportNotes.change([noteTargetId], { message: e.target.value })}
                  />
                  <span id="report-note-help" style={{ fontSize: '0.75rem', color: tooLongCount || emptyCount ? '#b91c1c' : '#64748b' }}>
                    {tooLongCount ? `Too long to send with an image for ${tooLongCount} selected student${tooLongCount > 1 ? 's' : ''}. Shorten it to 1024 characters. `
                      : emptyCount ? `No message for ${emptyCount} selected student${emptyCount > 1 ? 's' : ''}. Write one or attach the report image. `
                      : (noteScope === 'one' ? previewNote : editedNote).message.trim() ? attachReportImage ? 'Sent as the message under the image, not printed inside it. ' : 'Only this text is sent. '
                      : 'No message: only the report image is sent. '}
                    {editedNote.message.length}/{attachReportImage ? 1024 : 4000}
                  </span>
                </div>

                {/* Preview Selected Students Table */}
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                    Selected Recipients ({selectedStudentsList.length}):
                  </div>
                  <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table className="attendance-table" style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Room</th>
                          <th>Target Phone ({previewRecipient === 'both' ? 'parent and student' : previewRecipient})</th>
                          <th>Text</th>
                          <th style={{ textAlign: 'center' }}>Attended</th>
                          <th style={{ textAlign: 'center' }}>Percentage</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedStudentsList.map((s) => {
                          const phones = [
                            ...(previewRecipient !== 'student' ? [['Parent', s.parent_phone]] : []),
                            ...(previewRecipient !== 'parent' ? [['Student', s.phone_number]] : [])
                          ];
                          const own = hasOwnNote(reportNotes.notes, s.student_id);
                          const text = noteFor(reportNotes.notes, s.student_id);
                          return (
                            <tr key={s.student_id}>
                              <td>{s.name}</td>
                              <td>{s.room_number || 'N/A'}</td>
                              <td>
                                {phones.map(([label, phone]) => (
                                  <div key={label} style={{ color: phone ? '#16a34a' : '#dc2626', fontWeight: 600 }}>
                                    {previewRecipient === 'both' && <span style={{ color: '#64748b', fontWeight: 500 }}>{label}: </span>}
                                    {phone || 'Missing Phone!'}
                                  </div>
                                ))}
                              </td>
                              <td>
                                {own ? 'Own text' : text.image.trim() || text.message.trim() ? 'For all students' : 'None'}{' '}
                                <button type="button" onClick={() => handleWriteFor(s.student_id)} aria-label={`Write text for ${s.name}`} style={{ background: 'none', border: 'none', color: '#4338ca', fontWeight: 700, fontSize: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>
                                  {own ? 'Edit' : 'Write'}
                                </button>
                              </td>
                              <td style={{ textAlign: 'center' }}>{s.sessions_attended} / {s.sessions_conducted}</td>
                              <td style={{ textAlign: 'center', fontWeight: 700 }}>{s.attendance_percentage}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                {sendingNotifications && <span role="status" style={{ marginRight: 'auto', fontSize: '0.8rem', fontWeight: 600, color: '#b45309' }}>Stay on this page until the reports are queued.</span>}
                <button className="btn-secondary" onClick={closePreview} disabled={sendingNotifications}>
                  Cancel
                </button>
                <button
                  className={previewRecipient === 'student' ? 'btn-student-notify' : 'btn-parent-notify'}
                  onClick={handleSendNotifications}
                  disabled={sendingNotifications || selectedStudentIds.length === 0 || noRecipient || !notesReady || tooLongCount > 0 || emptyCount > 0}
                >
                  {sendingNotifications ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      <span>{sendProgress || 'Sending Reports...'}</span>
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      <span>{noRecipient ? 'Select who to send to' : <>Confirm & Send to {previewRecipient === 'both' ? `${selectedStudentIds.length} Parents & ${selectedStudentIds.length} Students` : `${selectedStudentIds.length} ${previewRecipient === 'parent' ? 'Parents' : 'Students'}`}</>}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 8. Notification Delivery Status Modal */}
      {deliveryStatusModalOpen && deliveryResults &&
        createPortal(
          <div className="modal-overlay" onClick={() => setDeliveryStatusModalOpen(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle2 size={22} style={{ color: '#10b981' }} />
                  <div>
                    <h3>Notification Delivery Status</h3>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Execution breakdown and real-time delivery confirmations
                    </span>
                  </div>
                </div>
                <button className="modal-close-btn" onClick={() => setDeliveryStatusModalOpen(false)}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body">
                {/* Stats cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>TOTAL DISPATCHED</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>
                      {deliveryResults.stats?.total || 0}
                    </div>
                  </div>
                  <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', color: '#047857', fontWeight: 600 }}>SUCCESSFUL</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#065f46' }}>
                      {deliveryResults.stats?.sent || 0}
                    </div>
                  </div>
                  <div style={{ background: '#fee2e2', border: '1px solid #fecaca', padding: '14px', borderRadius: '10px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.8rem', color: '#b91c1c', fontWeight: 600 }}>FAILED / SKIPPED</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#991b1b' }}>
                      {deliveryResults.stats?.failed || 0}
                    </div>
                  </div>
                </div>

                {/* Per-recipient detailed delivery logs */}
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '8px' }}>
                    Recipient Delivery Logs:
                  </div>
                  <div style={{ maxHeight: '280px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table className="attendance-table" style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Recipient Phone</th>
                          <th>Status</th>
                          <th>Details / Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(deliveryResults.results || []).map((r: any, idx: number) => (
                          <tr key={idx}>
                            <td style={{ fontWeight: 600 }}>{r.student_name}</td>
                            <td>{r.recipient_phone || '—'}</td>
                            <td>
                              <span className={`status-indicator ${r.status}`}>
                                {r.status === 'sent' ? '✓ Delivered' : '✗ Failed'}
                              </span>
                            </td>
                            <td style={{ fontSize: '0.75rem', color: r.status === 'sent' ? '#047857' : '#b91c1c' }}>
                              {r.error_message || 'Sent successfully via WhatsApp'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button className="generate-btn" onClick={() => setDeliveryStatusModalOpen(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 9. Student Session-By-Session History Modal */}
      {historyModalStudent &&
        createPortal(
          <div className="modal-overlay" onClick={() => setHistoryModalStudent(null)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <History size={22} style={{ color: '#4f46e5' }} />
                  <div>
                    <h3>{historyModalStudent.name} — Attendance History</h3>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Room {historyModalStudent.room_number || 'N/A'} • Period: {startDate} to {endDate}
                    </span>
                  </div>
                </div>
                <button className="modal-close-btn" onClick={() => setHistoryModalStudent(null)}>
                  <X size={20} />
                </button>
              </div>

              <div className="modal-body">
                {/* Mini Summary */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px' }}>
                  <div style={{ background: '#f8fafc', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Conducted</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{historyModalStudent.sessions_conducted}</div>
                  </div>
                  <div style={{ background: '#ecfdf5', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: '#047857' }}>Attended</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#047857' }}>{historyModalStudent.sessions_attended}</div>
                  </div>
                  <div style={{ background: '#fef3c7', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: '#b45309' }}>Late</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#b45309' }}>{historyModalStudent.late_arrivals}</div>
                  </div>
                  <div style={{ background: '#e0e7ff', padding: '10px', borderRadius: '8px', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.75rem', color: '#4338ca' }}>Rate</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#4338ca' }}>{historyModalStudent.attendance_percentage}%</div>
                  </div>
                </div>

                {/* History Session Records */}
                <div style={{ maxHeight: '350px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <table className="attendance-table" style={{ fontSize: '0.825rem' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Session</th>
                        <th>Status</th>
                        <th>Marked Time</th>
                        <th>Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyModalStudent.attendance_history.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                            {historyModalStudent.history_omitted
                              ? 'This period is too long to list every day. Choose fewer sessions or a shorter period.'
                              : 'No session records found for this period.'}
                          </td>
                        </tr>
                      ) : (
                        historyModalStudent.attendance_history.map((h, i) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{h.date}</td>
                            <td>{sessionOptions.find((o) => o.key === h.session_type.toLowerCase())?.label || h.session_type.replace(/_/g, ' ')}</td>
                            <td>
                              {h.status === 'present' ? (
                                <span style={{ color: '#15803d', fontWeight: 700, background: '#dcfce7', padding: '2px 8px', borderRadius: '4px' }}>
                                  ✓ Present (On-Time)
                                </span>
                              ) : h.status === 'late' ? (
                                <span style={{ color: '#b45309', fontWeight: 700, background: '#fef3c7', padding: '2px 8px', borderRadius: '4px' }}>
                                  ⏰ Late Arrival
                                </span>
                              ) : h.status === 'leave' ? (
                                <span style={{ color: '#0284c7', fontWeight: 700, background: '#e0f2fe', padding: '2px 8px', borderRadius: '4px' }}>
                                  🏖️ Approved Leave
                                </span>
                              ) : (
                                <span style={{ color: '#be123c', fontWeight: 700, background: '#ffe4e6', padding: '2px 8px', borderRadius: '4px' }}>
                                  ✗ Absent
                                </span>
                              )}
                            </td>
                            <td>{h.marked_time || '—'}</td>
                            <td>
                              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                {h.source === 'hsh_api'
                                  ? 'External HSH API'
                                  : h.source === 'leave_portal'
                                    ? 'Official Leave Portal'
                                    : 'Local BLE Scanner'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="modal-footer">
                <button className="btn-secondary" onClick={() => setHistoryModalStudent(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default AttendanceReportsView;
