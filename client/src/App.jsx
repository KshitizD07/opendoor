import { useEffect } from 'react';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import Lenis from 'lenis';
import { DoorRoute } from './components/motion';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import StudentDashboardPage from './pages/StudentDashboardPage.jsx';
import StudentBedsPage from './pages/StudentBedsPage.jsx';
import StudentGatepassPage from './pages/StudentGatepassPage.jsx';
import WardenDashboardPage from './pages/WardenDashboardPage.jsx';
import GuardScannerPage from './pages/GuardScannerPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import MfaVerifyPage from './pages/MfaVerifyPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import ProfileSettingsPage from './pages/ProfileSettingsPage.jsx';
import AppShell from './components/layout/AppShell.jsx';
import { Card, CardBody } from './components/ui/Card.jsx';

function NotFoundPage() {
  return (
    <AppShell variant="topbar">
      <div className="od-container" style={{ paddingBlock: 'var(--space-16)', maxWidth: '540px' }}>
        <Card>
          <CardBody style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', alignItems: 'center' }}>
            <span className="od-mono od-label-caps" style={{ color: 'var(--brand-accent)' }}>
              HTTP 404 · Route Not Found
            </span>
            <h1 className="od-display-lg">This door does not exist.</h1>
            <p style={{ color: 'var(--text-secondary)' }}>
              Return to the campus overview or jump straight into the student bed grid.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <Link to="/" className="od-btn od-btn--primary od-btn--md">
                Back to Overview
              </Link>
              <Link to="/student/beds" className="od-btn od-btn--secondary od-btn--md">
                Bed &amp; Room Grid
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}

/**
 * Root Vite Router implementing all routes specified in CONTRACT/session-plan.md.
 */
function App() {
  const location = useLocation();

  // Luxury inertial smooth scrolling (Lenis) synced cleanly with Framer Motion's useScroll
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const lenis = new Lenis({
      lerp: 0.13,
      smoothWheel: true,
    });

    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        <DoorRoute routeKey={location.pathname}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/mfa-verify" element={<MfaVerifyPage />} />

            {/* Student Portal */}
            <Route path="/student/dashboard" element={<StudentDashboardPage />} />
            <Route path="/student/beds" element={<StudentBedsPage />} />
            <Route path="/student/gatepass" element={<StudentGatepassPage />} />

            {/* Warden, Guard & Admin Portals */}
            <Route path="/warden/dashboard" element={<WardenDashboardPage />} />
            <Route path="/guard/scanner" element={<GuardScannerPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />

            {/* Profile Settings */}
            <Route path="/profile/settings" element={<ProfileSettingsPage />} />

            {/* Compatibility route aliases */}
            <Route path="/dashboard" element={<Navigate to="/student/dashboard" replace />} />
            <Route path="/booking" element={<Navigate to="/student/beds" replace />} />
            <Route path="/gatepass" element={<Navigate to="/student/gatepass" replace />} />
            <Route path="/guard/scan" element={<Navigate to="/guard/scanner" replace />} />

            {/* 404 Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </DoorRoute>
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;
