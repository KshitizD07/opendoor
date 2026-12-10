'use client';

import React from 'react';
import Link from 'next/link';
import useAuth from '@/hooks/useAuth';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Table from '@/components/ui/Table/Table';
import TableRow from '@/components/ui/Table/TableRow';
import TableCell from '@/components/ui/Table/TableCell';
import StatusBadge from '@/components/shared/StatusBadge';
import {
  BedDouble,
  ShieldAlert,
  Clock,
  ArrowUpRight,
  FileText,
  QrCode,
  Building,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

const MOCK_ACTIVITIES = [
  {
    id: 1,
    type: 'GatePass Approval',
    reference: 'Weekend Pass · City Library (GP-2026-8812)',
    timestamp: 'Today, 02:15 PM',
    authorizedBy: 'Warden Dr. S. Sharma',
    status: 'approved',
  },
  {
    id: 2,
    type: 'Bed Allocation Lock',
    reference: 'Nilgiri Hostel · Room 204 · Slot B',
    timestamp: '09 Oct 2026, 11:30 AM',
    authorizedBy: 'Central Allocation Engine',
    status: 'assigned',
  },
  {
    id: 3,
    type: 'Hostel Fee Payment',
    reference: 'Razorpay Order rzp_981a · ₹60,000',
    timestamp: '09 Oct 2026, 11:34 AM',
    authorizedBy: 'Payment Gateway',
    status: 'paid',
  },
  {
    id: 4,
    type: 'Student Onboarding',
    reference: 'Verification & Profile Setup',
    timestamp: '08 Oct 2026, 04:20 PM',
    authorizedBy: 'Hostel Administration',
    status: 'verified',
  },
];

export default function StudentDashboard() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      {/* ── 1. Hero Occupancy & Access Status Strip ────────────────── */}
      <section className="bg-surface-panel border border-surface-border rounded-xl p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          {/* Room Pod */}
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-lg bg-surface-bg border border-surface-border flex flex-col items-center justify-center shrink-0">
              <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider">ROOM</span>
              <span className="text-xl font-bold text-ink-primary">204</span>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-ink-primary">
                  {user?.hostelName || 'Nilgiri Hostel'} · Bed Slot B
                </h3>
                <Badge variant="purple" size="sm">Double Sharing</Badge>
                <Badge variant="muted" size="sm">Attached Bath</Badge>
              </div>
              <p className="mt-1 text-xs text-brand-green flex items-center gap-1.5 font-medium">
                <CheckCircle2 size="13" />
                Annual Allocation Confirmed & Verified by Warden
              </p>
            </div>
          </div>

          {/* Divider on large screens */}
          <div className="hidden lg:block w-px h-12 bg-surface-border" />

          {/* Campus Access State */}
          <div className="flex flex-col justify-center">
            <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider">
              CAMPUS ACCESS STATE
            </span>
            <div className="flex items-center gap-2 mt-1">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-green animate-pulse" />
              <span className="text-sm font-semibold text-ink-primary">
                Currently On Campus
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Next mandatory curfew: <span className="font-medium text-ink-secondary">10:00 PM tonight</span>
            </p>
          </div>

          {/* Action CTA */}
          <div className="flex items-center shrink-0">
            <Link href="/gatepass">
              <Button variant="primary" size="md" className="gap-1.5">
                + Request GatePass
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── 2. MidSection: Active Pass & Financial Overview ───────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Pass Card (7 cols) */}
        <section className="lg:col-span-7 bg-surface-panel border border-surface-border rounded-xl p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-surface-border">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-[15px] text-ink-primary">Approved Weekend GatePass</h3>
                  <StatusBadge status="approved" size="sm" />
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  ID: <span className="font-mono text-ink-secondary">GP-2026-8812</span> · Curfew Window
                </p>
              </div>
              <Link
                href="/gatepass"
                className="text-xs text-brand-purple hover:text-brand-purple-light flex items-center gap-1 font-medium transition-colors"
              >
                View Pass <ArrowUpRight size="13" />
              </Link>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-5">
              {/* Mini QR Stage */}
              <div className="w-28 h-28 bg-surface-bg border border-surface-border rounded-lg flex flex-col items-center justify-center p-2 shrink-0 self-center sm:self-start">
                <QrCode size="52" className="text-ink-primary opacity-80" />
                <span className="text-[10px] text-ink-muted font-mono mt-1">jti_9a2f7c01</span>
              </div>

              {/* Pass Details */}
              <div className="flex-1 space-y-3">
                <div>
                  <span className="text-[11px] font-bold text-ink-muted uppercase tracking-wider block">
                    DESTINATION & PURPOSE
                  </span>
                  <p className="text-sm font-semibold text-ink-primary mt-0.5">
                    National City Library · Tech Symposium
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-ink-muted block">Out Departure</span>
                    <span className="font-medium text-ink-primary">Today, 04:00 PM</span>
                  </div>
                  <div>
                    <span className="text-ink-muted block">Curfew Return</span>
                    <span className="font-semibold text-danger">Tonight, 09:30 PM</span>
                  </div>
                </div>

                <p className="text-[11px] text-ink-muted flex items-center gap-1">
                  <Clock size="12" /> Authorized by Warden Dr. S. Sharma
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Dues & Financial Ledger Strip (5 cols) */}
        <section className="lg:col-span-5 bg-surface-panel border border-surface-border rounded-xl p-5 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-start justify-between pb-4 border-b border-surface-border">
              <div>
                <h3 className="font-bold text-[15px] text-ink-primary">Semester Dues & Ledger</h3>
                <p className="text-xs text-ink-muted mt-0.5">Academic Year 2026-27 (Sem I)</p>
              </div>
              <Link
                href="/dues"
                className="text-xs text-brand-purple hover:text-brand-purple-light flex items-center gap-1 font-medium transition-colors"
              >
                Full Ledger <ArrowUpRight size="13" />
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 p-3.5 bg-surface-bg rounded-lg border border-surface-border">
              <div>
                <span className="text-[11px] font-medium text-ink-muted block">Total Billed</span>
                <span className="text-lg font-bold text-ink-primary">₹60,000</span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-ink-muted block">Outstanding Balance</span>
                <span className="text-lg font-bold text-brand-green">₹0</span>
              </div>
            </div>

            <p className="mt-3 text-xs text-brand-green flex items-center gap-1.5 font-medium">
              <CheckCircle2 size="13" /> Zero outstanding dues on record.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-surface-border">
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              className="gap-2 text-xs"
              onClick={() => window.open('#', '_blank')}
            >
              <FileText size="13" />
              Download Official Fee Receipt (PDF)
            </Button>
          </div>
        </section>
      </div>

      {/* ── 3. Edge-to-Edge Activity Audit Table ─────────────────── */}
      <section className="bg-surface-panel border border-surface-border rounded-xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-surface-border">
          <h3 className="font-bold text-[15px] text-ink-primary">Residential Activity & Gate History</h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Immutable audit logs of gate scans, room events, and pass requests.
          </p>
        </div>

        <Table
          headers={['EVENT TYPE', 'REFERENCE / DETAILS', 'TIMESTAMP', 'AUTHORIZED BY', 'STATUS']}
          caption="Recent residential activity log"
        >
          {MOCK_ACTIVITIES.map((act) => (
            <TableRow key={act.id}>
              <TableCell className="font-semibold text-ink-primary">
                {act.type}
              </TableCell>
              <TableCell muted>
                {act.reference}
              </TableCell>
              <TableCell nowrap className="text-ink-secondary text-xs">
                {act.timestamp}
              </TableCell>
              <TableCell muted className="text-xs">
                {act.authorizedBy}
              </TableCell>
              <TableCell>
                <StatusBadge status={act.status} size="sm" />
              </TableCell>
            </TableRow>
          ))}
        </Table>
      </section>
    </div>
  );
}
