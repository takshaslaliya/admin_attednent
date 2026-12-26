import React, { lazy, Suspense, useState, useEffect } from 'react';
import { Routes, Route, useLocation, useNavigate, useParams, Navigate } from 'react-router-dom';
import apiClient from '../services/apiClient';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminHeader } from '../components/AdminHeader';

import { useAuth } from '../context/AuthContext';
import { PageSkeleton } from '../components/PageSkeleton';
import { PageErrorBoundary } from '../components/PageErrorBoundary';

// Each page is its own file, downloaded when it is first opened.
const DashboardOverview = lazy(() => import('./views/DashboardOverview').then((m) => ({ default: m.DashboardOverview })));
const AttendanceReportsView = lazy(() => import('./views/AttendanceReportsView').then((m) => ({ default: m.AttendanceReportsView })));
const OneDayAttendanceView = lazy(() => import('./views/OneDayAttendanceView').then((m) => ({ default: m.OneDayAttendanceView })));
const StudentsManagementView = lazy(() => import('./views/StudentsManagementView').then((m) => ({ default: m.StudentsManagementView })));
const GroupsManagementView = lazy(() => import('./views/GroupsManagementView').then((m) => ({ default: m.GroupsManagementView })));
const LeadersManagementView = lazy(() => import('./views/LeadersManagementView').then((m) => ({ default: m.LeadersManagementView })));
const WhatsAppMessagingView = lazy(() => import('./views/WhatsAppMessagingView').then((m) => ({ default: m.WhatsAppMessagingView })));
const WhatsAppHistoryView = lazy(() => import('./views/WhatsAppHistoryView').then((m) => ({ default: m.WhatsAppHistoryView })));
const LiveAttendanceManager = lazy(() => import('./views/LiveAttendanceManager').then((m) => ({ default: m.LiveAttendanceManager })));
const CreateSessionView = lazy(() => import('./views/CreateSessionView').then((m) => ({ default: m.CreateSessionView })));
const SessionsManagementView = lazy(() => import('./views/SessionsManagementView').then((m) => ({ default: m.SessionsManagementView })));
const DeviceSecurityView = lazy(() => import('./views/DeviceSecurityView').then((m) => ({ default: m.DeviceSecurityView })));
const LeavesManagementView = lazy(() => import('./views/LeavesManagementView').then((m) => ({ default: m.LeavesManagementView })));
const FloorStringsView = lazy(() => import('./views/FloorStringsView').then((m) => ({ default: m.FloorStringsView })));
const WhatsAppTemplatesView = lazy(() => import('./views/WhatsAppTemplatesView').then((m) => ({ default: m.WhatsAppTemplatesView })));
const SessionViewerCredentialsView = lazy(() => import('./views/SessionViewerCredentialsView').then((m) => ({ default: m.SessionViewerCredentialsView })));
const FormsManagementView = lazy(() => import('./views/FormsManagementView').then((m) => ({ default: m.FormsManagementView })));
const FormAnalyticsDetailView = lazy(() => import('./views/FormAnalyticsDetailView').then((m) => ({ default: m.FormAnalyticsDetailView })));
const RecycleBinView = lazy(() => import('./views/RecycleBinView').then((m) => ({ default: m.RecycleBinView })));

const SessionViewWrapper: React.FC<{ onSessionDeleted: () => void }> = ({ onSessionDeleted }) => {
  const { sessionKey } = useParams<{ sessionKey: string }>();
  if (!sessionKey) return <Navigate to="/" replace />;
  return <LiveAttendanceManager sessionKey={sessionKey} onSessionDeleted={onSessionDeleted} />;
};

export const AdminLayout: React.FC = () => {
  const { admin } = useAuth();
  const isLeader = admin?.role === 'LEADER' || admin?.role === 'floor_leader';
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(() => {
      if (!document.hidden) fetchSessions();
    }, 4000);
    return () => clearInterval(interval);
  }, [location.pathname]);

  const fetchSessions = async () => {
    try {
      const res = await apiClient.get('/admin/sessions');
      if (res.data.success && Array.isArray(res.data.data) && res.data.data.length > 0) {
        setSessions(res.data.data);
      } else {
        const altRes = await apiClient.get('/attendance/schedule-data');
        if (Array.isArray(altRes.data) && altRes.data.length > 0) {
          setSessions(altRes.data);
        }
      }
    } catch (e) {
      console.error('Failed to load sidebar sessions:', e);
    }
  };

  const getHeaderInfo = () => {
    const p = location.pathname;
    if (p === '/' || p === '/dashboard') {
      return { title: 'Dashboard Overview', subtitle: "Live attendance statistics & hostel operations" };
    }
    if (p === '/attendance' || p === '/attendance-reports') {
      return { title: 'Attendance Reports', subtitle: 'Detailed reports for any dates, student analytics & parent notifications' };
    }
    if (p === '/one-day-attendance') {
      return { title: 'One-Day Attendance', subtitle: 'On-demand session creation, student marking windows & individual reports' };
    }
    if (p === '/students') {
      return { title: 'Student Management', subtitle: 'Manage active students, floor & room assignments' };
    }
    if (p === '/groups' || p === '/student-groups') {
      return { title: 'Student Groups Management', subtitle: 'Create multiple groups, link students, and auto-sync API groups' };
    }
    if (p === '/leaders') {
      return { title: 'User Credentials Management', subtitle: 'Create, assign multiple floors, and manage user login credentials' };
    }
    if (p === '/session-viewers') {
      return { title: 'Session Viewer Credentials', subtitle: 'Assign unique access numbers to view live attendance only for selected sessions' };
    }
    if (p === '/strings' || p === '/floor-strings' || p === '/generate-string') {
      return { title: 'Floor String Generator', subtitle: 'Generate and manage floor-wise unique security strings (1 string per floor)' };
    }
    if (p === '/messages') {
      return { title: 'WhatsApp Automation', subtitle: 'Manage sending numbers, daily wishes and broadcasts' };
    }
    if (p === '/whatsapp-history') {
      return { title: 'WhatsApp Message History', subtitle: 'Follow, pause and resume your sends, and retry failed messages' };
    }
    if (p === '/templates' || p === '/whatsapp-templates') {
      return { title: 'WhatsApp Message Templates', subtitle: 'Create & manage reusable message templates with dynamic variables and images' };
    }
    if (p.startsWith('/forms/') && (p.includes('/analytics') || p.includes('/report'))) {
      return { title: 'Form Analytics & Report', subtitle: 'Detailed student responses, vote breakdowns, and participation logs' };
    }
    if (p === '/forms' || p === '/polls') {
      return { title: 'Forms & Polls Management', subtitle: 'Create surveys, polls, view response analytics and track student engagement' };
    }
    if (p === '/recycle-bin' || p === '/data-recovery') {
      return { title: 'Recycle Bin & Data Recovery', subtitle: '48-hour temporary recovery system & centralized database audit' };
    }
    if (p === '/security') {
      return { title: 'Proxy & Multi-Account Security Audit', subtitle: 'Detect and resolve cross-student logins from same IP / Device' };
    }
    if (p === '/leaves') {
      return { title: 'Approved Leave Management', subtitle: 'Sync and track college approved leaves and auto-excused attendance' };
    }
    if (p === '/session_add' || p === '/add_session') {
      return { title: 'Create Session', subtitle: 'Add a new dynamic attendance schedule' };
    }
    if (p === '/sessions' || p === '/session-management' || p === '/manage-sessions') {
      return { title: 'Attendance Session Management', subtitle: 'Configure sessions, enable two-phase attendance, and manage timings' };
    }
    if (p.startsWith('/session/')) {
      const key = p.replace('/session/', '');
      const s = sessions.find(item => item.session_key === key);
      return { title: `${s?.session_name || 'Session'} Control`, subtitle: 'Configure live timings and review attendance' };
    }
    return { title: 'Admin Control Center' };
  };

  const headerInfo = getHeaderInfo();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', width: '100vw', backgroundColor: '#f8fafc' }}>
      {/* Sidebar */}
      <AdminSidebar
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        sessions={sessions}
      />

      {/* Main Container */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflowY: 'auto' }}>
        <AdminHeader
          title={headerInfo.title}
          subtitle={headerInfo.subtitle}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />
        <div className="admin-view-content-wrapper">
          <PageErrorBoundary key={location.pathname}>
          <Suspense fallback={<PageSkeleton />}>
          <Routes>
            <Route path="/" element={<DashboardOverview />} />
            <Route path="/dashboard" element={<DashboardOverview />} />
            <Route path="/attendance" element={<AttendanceReportsView />} />
            <Route path="/attendance-reports" element={<AttendanceReportsView />} />
            <Route path="/one-day-attendance" element={<OneDayAttendanceView />} />
            <Route path="/students" element={<StudentsManagementView />} />
            <Route path="/groups" element={<GroupsManagementView />} />
            <Route path="/student-groups" element={<GroupsManagementView />} />
            <Route path="/leaders" element={!isLeader ? <LeadersManagementView /> : <Navigate to="/" replace />} />
            <Route path="/session-viewers" element={!isLeader ? <SessionViewerCredentialsView /> : <Navigate to="/" replace />} />
            <Route path="/strings" element={!isLeader ? <FloorStringsView /> : <Navigate to="/" replace />} />
            <Route path="/floor-strings" element={!isLeader ? <FloorStringsView /> : <Navigate to="/" replace />} />
            <Route path="/generate-string" element={!isLeader ? <FloorStringsView /> : <Navigate to="/" replace />} />
            <Route path="/messages" element={<WhatsAppMessagingView />} />
            <Route path="/whatsapp-history" element={<WhatsAppHistoryView />} />
            <Route path="/templates" element={<WhatsAppTemplatesView />} />
            <Route path="/whatsapp-templates" element={<WhatsAppTemplatesView />} />
            <Route path="/forms" element={<FormsManagementView />} />
            <Route path="/polls" element={<FormsManagementView />} />
            <Route path="/forms/:formId/analytics" element={<FormAnalyticsDetailView />} />
            <Route path="/forms/:formId/report" element={<FormAnalyticsDetailView />} />
            <Route path="/recycle-bin" element={!isLeader ? <RecycleBinView /> : <Navigate to="/" replace />} />
            <Route path="/data-recovery" element={!isLeader ? <RecycleBinView /> : <Navigate to="/" replace />} />
            <Route path="/leaves" element={<LeavesManagementView />} />
            <Route path="/security" element={<DeviceSecurityView />} />
            <Route path="/sessions" element={!isLeader ? <SessionsManagementView /> : <Navigate to="/" replace />} />
            <Route path="/session-management" element={!isLeader ? <SessionsManagementView /> : <Navigate to="/" replace />} />
            <Route path="/manage-sessions" element={!isLeader ? <SessionsManagementView /> : <Navigate to="/" replace />} />
            <Route path="/session_add" element={!isLeader ? <CreateSessionView onAdded={() => { fetchSessions(); navigate('/'); }} /> : <Navigate to="/" replace />} />
            <Route path="/add_session" element={!isLeader ? <CreateSessionView onAdded={() => { fetchSessions(); navigate('/'); }} /> : <Navigate to="/" replace />} />
            <Route path="/session/:sessionKey" element={<SessionViewWrapper onSessionDeleted={() => { fetchSessions(); navigate('/'); }} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
          </PageErrorBoundary>
        </div>
      </main>
    </div>
  );
};
