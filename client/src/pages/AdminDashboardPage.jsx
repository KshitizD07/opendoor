import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  GitMerge,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input, { Select } from '@/components/ui/Input';
import Table, { TableRow, TableCell } from '@/components/ui/Table';
import StatusBadge from '@/components/shared/StatusBadge';
import ConfirmDialog from '@/components/shared/ConfirmDialog';
import AlertBanner from '@/components/ui/AlertBanner';
import EmptyState from '@/components/ui/EmptyState';
import { DoorStagger, DoorStaggerItem, ShutterLoader } from '@/components/motion';
import { useToast } from '@/context/ToastContext';
import useAuth from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';
import { tokenStore } from '@/lib/auth';

const CSV_PLACEHOLDER = 'rollNumber,email,fullName,role,status\n2026CS0991,new.student@univ.edu,Kavya Nair,student,active';

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);

  const [tab, setTab] = useState('users'); // 'users' | 'rounds' | 'inventory' | 'rules' | 'audit'
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);

  const [pendingUsers, setPendingUsers] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [rounds, setRounds] = useState([]);
  const [feeStructures, setFeeStructures] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [inventoryHostelId, setInventoryHostelId] = useState('');
  const [inventoryData, setInventoryData] = useState({ floors: [], rooms: [] });
  const [gatepassRules, setGatepassRules] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');

  // Forms
  const [importCsv, setImportCsv] = useState('');
  const [deleteUserId, setDeleteUserId] = useState('');
  const [newRound, setNewRound] = useState({ name: '', type: 'semester' });
  const [newFee, setNewFee] = useState({ roundId: '', hostelId: '', roomType: 'double', amountInr: '60000' });
  const [newAssignment, setNewAssignment] = useState({
    wardenId: '',
    hostelId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 180 * 86400_000).toISOString().slice(0, 10),
    isActing: false,
  });

  const [newHostel, setNewHostel] = useState({ name: '', type: 'boys', address: '' });
  const [newFloor, setNewFloor] = useState({ hostelId: '', floorNumber: '1' });
  const [newRoom, setNewRoom] = useState({ hostelId: '', floorId: '', roomNumber: '', type: 'double' });
  const [newBed, setNewBed] = useState({ hostelId: '', roomId: '', label: 'A', status: 'available' });

  const [ruleForm, setRuleForm] = useState({
    hostelId: '',
    dayClass: 'weekday',
    passFreeFrom: '08:00',
    passFreeTo: '18:00',
  });
  const [holidayForm, setHolidayForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    name: '',
    hostelId: '',
  });

  const loadInventoryForHostel = useCallback(
    async (hId) => {
      if (!isLive || !hId) return;
      try {
        const res = await api.get(`${API.BEDS.AVAILABILITY}?hostelId=${encodeURIComponent(hId)}`);
        setInventoryData({
          floors: res?.data?.floors ?? [],
          rooms: res?.data?.rooms ?? [],
        });
      } catch {
        setInventoryData({ floors: [], rooms: [] });
      }
    },
    [isLive]
  );

  const loadAdminData = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    setLoadError('');
    try {
      const auditParams = new URLSearchParams({ limit: '40' });
      if (auditEntityFilter.trim()) auditParams.set('entityType', auditEntityFilter.trim());

      const [
        pendingRes,
        dupRes,
        roundsRes,
        feesRes,
        assignRes,
        hostelsRes,
        rulesRes,
        holidaysRes,
        auditRes,
      ] = await Promise.all([
        api.get(API.ADMIN.USERS_PENDING).catch(() => null),
        api.get(API.ADMIN.DUPLICATES).catch(() => null),
        api.get(API.ADMIN.BOOKING_ROUNDS).catch(() => null),
        api.get(API.ADMIN.FEE_STRUCTURES).catch(() => null),
        api.get(API.ADMIN.WARDEN_ASSIGNMENTS).catch(() => null),
        api.get(API.ADMIN.HOSTELS).catch(() => null),
        api.get(API.GATEPASSES.RULES).catch(() => null),
        api.get(API.ADMIN.HOLIDAYS).catch(() => null),
        api.get(`${API.ADMIN.AUDIT_LOGS}?${auditParams.toString()}`).catch(() => null),
      ]);

      if (!pendingRes && !roundsRes && !hostelsRes && !auditRes) {
        setLoadError('Unable to reach Admin API endpoints. Check your Super Admin session and backend status.');
      }

      setPendingUsers(pendingRes?.data?.users ?? []);
      setDuplicates(dupRes?.data?.duplicates ?? []);
      const roundList = roundsRes?.data?.rounds ?? [];
      setRounds(roundList);
      setFeeStructures(feesRes?.data?.feeStructures ?? []);
      setAssignments(assignRes?.data?.assignments ?? []);

      const hostelList = hostelsRes?.data?.hostels ?? [];
      setHostels(hostelList);

      const activeHId =
        inventoryHostelId && hostelList.some((h) => h.id === inventoryHostelId)
          ? inventoryHostelId
          : hostelList[0]?.id ?? '';
      if (activeHId) {
        setInventoryHostelId(activeHId);
        await loadInventoryForHostel(activeHId);
      }

      setNewFee((p) => ({
        ...p,
        roundId: p.roundId || roundList[0]?.id || '',
        hostelId: p.hostelId || hostelList[0]?.id || '',
      }));
      setNewAssignment((p) => ({ ...p, hostelId: p.hostelId || hostelList[0]?.id || '' }));
      setNewFloor((p) => ({ ...p, hostelId: p.hostelId || hostelList[0]?.id || '' }));
      setNewRoom((p) => ({ ...p, hostelId: p.hostelId || hostelList[0]?.id || '' }));
      setNewBed((p) => ({ ...p, hostelId: p.hostelId || hostelList[0]?.id || '' }));

      setGatepassRules(rulesRes?.data?.rules ?? []);
      setHolidays(holidaysRes?.data?.holidays ?? rulesRes?.data?.holidays ?? []);
      setAuditLogs(auditRes?.data?.logs ?? []);
    } finally {
      setLoading(false);
    }
  }, [isLive, auditEntityFilter, inventoryHostelId, loadInventoryForHostel]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleApproveUser = async (id) => {
    if (!isLive) {
      setPendingUsers((prev) => prev.filter((u) => u.id !== id));
      addToast('User approved (demo).', 'success');
      return;
    }
    setBusy(true);
    try {
      await api.post(API.ADMIN.USER_APPROVE(id));
      addToast('Student account activated.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Unable to approve user.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleImportRoster = async (e) => {
    e.preventDefault();
    if (!importCsv.trim()) {
      addToast('Paste CSV lines or JSON user array to import.', 'warning');
      return;
    }
    if (!isLive) {
      setImportCsv('');
      addToast('Roster processed (demo).', 'success');
      return;
    }
    setBusy(true);
    try {
      let payload;
      const trimmed = importCsv.trim();
      if (trimmed.startsWith('[')) {
        payload = { users: JSON.parse(trimmed) };
      } else {
        payload = { csv: trimmed };
      }
      const res = await api.post(API.ADMIN.USERS_IMPORT, payload);
      const d = res?.data ?? {};
      setImportCsv('');
      addToast(`Imported ${d.importedCount ?? 0} users (${d.skippedCount ?? 0} skipped/duplicates).`, 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Bulk roster import failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const executeMergeDuplicate = async (sourceUserId, targetUserId) => {
    if (!isLive) {
      addToast('Merged duplicate profile (demo).', 'success');
      return;
    }
    setBusy(true);
    try {
      await api.post(API.ADMIN.USERS_MERGE, {
        sourceUserId,
        targetUserId,
        reason: 'Admin duplicate reconciliation',
      });
      addToast('Profiles consolidated with permanent audit log.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Merge failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const executeDeleteUser = async (targetId) => {
    if (!targetId) return;
    if (!isLive) {
      setDeleteUserId('');
      addToast('User marked departed (demo).', 'info');
      return;
    }
    setBusy(true);
    try {
      await api.delete(API.ADMIN.USER_DELETE(targetId));
      setDeleteUserId('');
      addToast('User marked departed & queued for retention purge.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'User deletion failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestDeleteUser = (e) => {
    e.preventDefault();
    const trimmed = deleteUserId.trim();
    if (!trimmed) {
      addToast('Enter a valid User UUID before marking departed.', 'warning');
      return;
    }
    setConfirmAction({ type: 'deleteUser', userId: trimmed });
  };

  const handleConfirmedAdminAction = async () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'deleteUser') {
      await executeDeleteUser(confirmAction.userId);
    } else if (confirmAction.type === 'mergeDuplicate') {
      await executeMergeDuplicate(confirmAction.sourceUserId, confirmAction.targetUserId);
    }
    setConfirmAction(null);
  };

  const handleCreateRound = async (e) => {
    e.preventDefault();
    if (!newRound.name.trim()) return;
    const now = Date.now();
    try {
      await api.post(API.ADMIN.BOOKING_ROUNDS, {
        name: newRound.name.trim(),
        type: newRound.type,
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + 14 * 86400000).toISOString(),
        verificationDeadline: new Date(now + 21 * 86400000).toISOString(),
        collectPayment: newRound.type === 'semester',
        isPaymentStepRequired: newRound.type === 'semester',
      });
      setNewRound({ name: '', type: 'semester' });
      addToast('Booking round created.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to create booking round.', 'error');
    }
  };

  const handleSaveFeeStructure = async (e) => {
    e.preventDefault();
    const amountPaise = Math.round(Number(newFee.amountInr) * 100);
    if (!newFee.roundId || !newFee.hostelId || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      addToast('Select round, hostel, and positive INR fee.', 'warning');
      return;
    }
    try {
      await api.post(API.ADMIN.FEE_STRUCTURES, {
        roundId: newFee.roundId,
        hostelId: newFee.hostelId,
        roomType: newFee.roomType,
        amountPaise,
      });
      addToast('Fee structure saved.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to save fee structure.', 'error');
    }
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!newAssignment.wardenId.trim() || !newAssignment.hostelId) {
      addToast('Warden UUID and Hostel are required.', 'warning');
      return;
    }
    try {
      await api.post(API.ADMIN.WARDEN_ASSIGNMENTS, {
        wardenId: newAssignment.wardenId.trim(),
        hostelId: newAssignment.hostelId,
        startDate: newAssignment.startDate,
        endDate: newAssignment.endDate,
        isActing: Boolean(newAssignment.isActing),
      });
      setNewAssignment((p) => ({ ...p, wardenId: '' }));
      addToast('Warden hostel assignment saved.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to assign warden.', 'error');
    }
  };

  const handleCreateHostel = async (e) => {
    e.preventDefault();
    if (!newHostel.name.trim()) return;
    try {
      await api.post(API.ADMIN.HOSTELS, {
        name: newHostel.name.trim(),
        type: newHostel.type,
        address: newHostel.address.trim() || undefined,
      });
      setNewHostel({ name: '', type: 'boys', address: '' });
      addToast('Hostel wing created.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to create hostel.', 'error');
    }
  };

  const handleCreateFloor = async (e) => {
    e.preventDefault();
    if (!newFloor.hostelId) return;
    try {
      await api.post(API.ADMIN.FLOORS, {
        hostelId: newFloor.hostelId,
        floorNumber: Number(newFloor.floorNumber),
      });
      addToast('Floor added.', 'success');
      await loadInventoryForHostel(inventoryHostelId || newFloor.hostelId);
    } catch (err) {
      addToast(err.message || 'Failed to add floor.', 'error');
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    const targetFloorId = newRoom.floorId || inventoryData.floors[0]?.id;
    if (!inventoryHostelId || !targetFloorId || !newRoom.roomNumber.trim()) {
      addToast('Select floor and enter room number.', 'warning');
      return;
    }
    try {
      await api.post(API.ADMIN.ROOMS, {
        hostelId: inventoryHostelId,
        floorId: targetFloorId,
        roomNumber: newRoom.roomNumber.trim(),
        type: newRoom.type,
      });
      setNewRoom((p) => ({ ...p, roomNumber: '' }));
      addToast('Room created.', 'success');
      await loadInventoryForHostel(inventoryHostelId);
    } catch (err) {
      addToast(err.message || 'Failed to create room.', 'error');
    }
  };

  const handleCreateBed = async (e) => {
    e.preventDefault();
    const targetRoomId = newBed.roomId || inventoryData.rooms[0]?.id;
    if (!inventoryHostelId || !targetRoomId || !newBed.label.trim()) {
      addToast('Select room and enter bed label.', 'warning');
      return;
    }
    try {
      await api.post(API.ADMIN.BEDS, {
        hostelId: inventoryHostelId,
        roomId: targetRoomId,
        label: newBed.label.trim(),
        status: newBed.status,
      });
      addToast('Bed created.', 'success');
      await loadInventoryForHostel(inventoryHostelId);
    } catch (err) {
      addToast(err.message || 'Failed to create bed.', 'error');
    }
  };

  const handleToggleBedStatus = async (bed) => {
    const nextStatus = bed.status === 'blocked' ? 'available' : 'blocked';
    try {
      await api.put(`${API.ADMIN.BEDS}/${bed.id}`, { status: nextStatus });
      addToast(`Bed ${bed.code} marked ${nextStatus}.`, 'info');
      await loadInventoryForHostel(inventoryHostelId);
    } catch (err) {
      addToast(err.message || 'Could not update bed status.', 'error');
    }
  };

  const handleSaveRule = async (e) => {
    e.preventDefault();
    try {
      await api.post(API.ADMIN.GATEPASS_RULES, {
        hostelId: ruleForm.hostelId || null,
        dayClass: ruleForm.dayClass,
        passFreeFrom: ruleForm.passFreeFrom.trim() || null,
        passFreeTo: ruleForm.passFreeTo.trim() || null,
      });
      addToast('GatePass rule updated.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to update rule.', 'error');
    }
  };

  const handleCreateHoliday = async (e) => {
    e.preventDefault();
    if (!holidayForm.name.trim()) return;
    try {
      await api.post(API.ADMIN.HOLIDAYS, {
        date: holidayForm.date,
        name: holidayForm.name.trim(),
        hostelId: holidayForm.hostelId || null,
      });
      setHolidayForm((p) => ({ ...p, name: '' }));
      addToast('Campus holiday added.', 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Failed to add holiday.', 'error');
    }
  };

  const handleDeleteHoliday = async (id) => {
    try {
      await api.delete(`${API.ADMIN.HOLIDAYS}/${id}`);
      addToast('Holiday removed.', 'info');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'Could not delete holiday.', 'error');
    }
  };

  const handleCsvExport = async (endpoint, filename) => {
    try {
      const token = tokenStore.get();
      const res = await fetch(endpoint, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const csv = await res.text();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      addToast(`Exported ${filename} (audited).`, 'success');
      await loadAdminData();
    } catch (err) {
      addToast(err.message || 'CSV export failed.', 'error');
    }
  };

  return (
    <RoleShell allowedRole="super_admin">
      <PageHeader
        kicker="Super Admin Governance"
        title="Campus Administration Console"
        subtitle="Manage student roster integrity, booking rounds, fee structures, warden scopes, campus inventory, and immutable audit logs."
        action={
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <Button variant="secondary" size="sm" onClick={loadAdminData} loading={loading}>
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleCsvExport(API.ADMIN.EXPORT_SCANS, 'opendoor-scans.csv')}
            >
              <Download size={14} aria-hidden="true" />
              Scans CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleCsvExport(API.ADMIN.EXPORT_PAYMENTS, 'opendoor-payments.csv')}
            >
              <Download size={14} aria-hidden="true" />
              Payments CSV
            </Button>
          </div>
        }
      />

      <div className="od-workspace-pad">
        {!isLive && (
          <AlertBanner
            variant="info"
            title="Offline Preview Mode - Live Super Admin Session Required"
            action={
              <Link to="/login" className="od-btn od-btn--secondary od-btn--xs">
                Sign in with Super Admin + TOTP
              </Link>
            }
          >
            Roster approvals, duplicate consolidation, hostel inventory creation, and immutable audit logs require a live authenticated Super Admin session.
          </AlertBanner>
        )}

        {loadError && (
          <AlertBanner
            variant="warning"
            action={
              <Button size="xs" variant="secondary" onClick={loadAdminData} loading={loading}>
                Retry Sync
              </Button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        {loading && (
          <ShutterLoader label="Synchronizing Super Admin governance ledger…" rows={3} />
        )}

        {/* Metric Strip */}
        <DoorStagger className="od-kpi-grid">
          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Pending Verifications</span>
                <p className="od-heading-xl od-mono" style={{ marginTop: '6px' }}>{pendingUsers.length}</p>
              </CardBody>
            </Card>
          </DoorStaggerItem>
          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Duplicate Candidates</span>
                <p className="od-heading-xl od-mono" style={{ marginTop: '6px' }}>{duplicates.length}</p>
              </CardBody>
            </Card>
          </DoorStaggerItem>
          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Booking Rounds</span>
                <p className="od-heading-xl od-mono" style={{ marginTop: '6px' }}>{rounds.length}</p>
              </CardBody>
            </Card>
          </DoorStaggerItem>
          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Hostel Wings</span>
                <p className="od-heading-xl od-mono" style={{ marginTop: '6px' }}>{hostels.length}</p>
              </CardBody>
            </Card>
          </DoorStaggerItem>
        </DoorStagger>

        {/* Section Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }} role="tablist">
          {[
            { id: 'users', label: `Users & Integrity (${pendingUsers.length})` },
            { id: 'rounds', label: `Rounds, Fees & Wardens (${rounds.length})` },
            { id: 'inventory', label: `Campus Inventory (${hostels.length})` },
            { id: 'rules', label: `Rules & Holidays (${holidays.length})` },
            { id: 'audit', label: `Audit Ledger (${auditLogs.length})` },
          ].map((item) => (
            <Button
              key={item.id}
              variant={tab === item.id ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Pending Account Verifications</CardTitle>
                  <CardDescription>Activate registered students before they can lock beds or request GatePasses.</CardDescription>
                </div>
                <Badge variant="warning" dot>{pendingUsers.length} Pending</Badge>
              </CardHeader>
              <CardBody style={{ padding: 0 }}>
                {pendingUsers.length === 0 ? (
                  <EmptyState icon={<Users size={24} />} title="No pending accounts" description="All registered users have been reviewed." />
                ) : (
                  <Table
                    headers={['Roll Number', 'Student', 'Email', 'Status', 'Action']}
                    caption="Pending account verifications"
                  >
                    {pendingUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell label="Roll" mono>{u.rollNumber}</TableCell>
                        <TableCell label="Student">{u.fullName}</TableCell>
                        <TableCell label="Email">{u.email}</TableCell>
                        <TableCell label="Status"><StatusBadge status={u.status} /></TableCell>
                        <TableCell label="Action" align="right">
                          <Button size="xs" variant="primary" loading={busy} onClick={() => handleApproveUser(u.id)}>
                            <CheckCircle2 size={13} aria-hidden="true" />
                            Approve
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </Table>
                )}
              </CardBody>
            </Card>

            <div className="od-dashboard-split">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Bulk Roster Import (CSV / JSON)</CardTitle>
                    <CardDescription>Import users with automatic email &amp; roll-number duplicate check.</CardDescription>
                  </div>
                </CardHeader>
                <CardBody>
                  <form onSubmit={handleImportRoster} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <textarea
                      className="od-textarea od-mono"
                      rows={4}
                      value={importCsv}
                      onChange={(e) => setImportCsv(e.target.value)}
                      placeholder={CSV_PLACEHOLDER}
                      aria-label="Bulk roster CSV or JSON"
                    />
                    <Button type="submit" size="sm" loading={busy}>
                      <Upload size={14} aria-hidden="true" />
                      Import Roster
                    </Button>
                  </form>
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>User Departure / Audited Removal</CardTitle>
                    <CardDescription>Marks user departed and queues 30-day retention purge.</CardDescription>
                  </div>
                </CardHeader>
                <CardBody>
                  <form onSubmit={handleRequestDeleteUser} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <Input
                      label="User UUID"
                      value={deleteUserId}
                      onChange={(e) => setDeleteUserId(e.target.value)}
                      placeholder="User UUID to mark departed"
                      mono
                      required
                    />
                    <Button type="submit" size="sm" variant="danger" loading={busy}>
                      <Trash2 size={14} aria-hidden="true" />
                      Mark Departed
                    </Button>
                  </form>
                </CardBody>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Data Integrity · Duplicate Identities</CardTitle>
                  <CardDescription>Merging consolidates bookings, payments, dues, and GatePasses with a permanent audit row.</CardDescription>
                </div>
              </CardHeader>
              <CardBody>
                {duplicates.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>
                    No duplicate student records detected.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    {duplicates.map((dup, idx) => (
                      <div
                        key={`${dup.primary?.id}-${dup.duplicate?.id}-${idx}`}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 'var(--space-3)',
                          padding: 'var(--space-3)',
                          border: '1px solid var(--border-hairline)',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        <div>
                          <p className="od-mono" style={{ fontWeight: 600 }}>{dup.reason ?? 'Matching identifier'}</p>
                          <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                            Primary: {dup.primary?.fullName} ({dup.primary?.rollNumber}) ← Duplicate: {dup.duplicate?.fullName} ({dup.duplicate?.rollNumber})
                          </p>
                        </div>
                        {dup.primary?.id && dup.duplicate?.id && (
                          <Button
                            size="xs"
                            variant="secondary"
                            loading={busy}
                            onClick={() =>
                              setConfirmAction({
                                type: 'mergeDuplicate',
                                sourceUserId: dup.duplicate.id,
                                targetUserId: dup.primary.id,
                                label: `${dup.duplicate?.fullName} (${dup.duplicate?.rollNumber}) → ${dup.primary?.fullName} (${dup.primary?.rollNumber})`,
                              })
                            }
                          >
                            <GitMerge size={13} aria-hidden="true" />
                            Merge into Primary
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        )}

        {tab === 'rounds' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Booking Rounds</CardTitle>
                  <CardDescription>Open semester or room-change allotment windows.</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <form onSubmit={handleCreateRound} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)', alignItems: 'end' }}>
                  <Input
                    label="Round Name"
                    value={newRound.name}
                    onChange={(e) => setNewRound((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Spring 2027 Allotment"
                  />
                  <Select
                    label="Round Type"
                    value={newRound.type}
                    onChange={(e) => setNewRound((p) => ({ ...p, type: e.target.value }))}
                  >
                    <option value="semester">semester</option>
                    <option value="room_change">room_change</option>
                  </Select>
                  <Button type="submit" size="md">
                    <Plus size={14} aria-hidden="true" />
                    Create Round
                  </Button>
                </form>

                <Table headers={['Name', 'Type', 'Starts', 'Ends']} caption="Booking rounds">
                  {rounds.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell label="Name">{r.name}</TableCell>
                      <TableCell label="Type" mono>{r.type}</TableCell>
                      <TableCell label="Starts" mono>{String(r.startsAt ?? r.starts_at).slice(0, 10)}</TableCell>
                      <TableCell label="Ends" mono>{String(r.endsAt ?? r.ends_at).slice(0, 10)}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              </CardBody>
            </Card>

            <div className="od-dashboard-split">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Fee Structures</CardTitle>
                    <CardDescription>Configure semester tariff per hostel and room type.</CardDescription>
                  </div>
                </CardHeader>
                <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <form onSubmit={handleSaveFeeStructure} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <div className="od-two-col">
                      <Select label="Round" value={newFee.roundId} onChange={(e) => setNewFee((p) => ({ ...p, roundId: e.target.value }))}>
                        {rounds.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </Select>
                      <Select label="Hostel" value={newFee.hostelId} onChange={(e) => setNewFee((p) => ({ ...p, hostelId: e.target.value }))}>
                        {hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                      </Select>
                    </div>
                    <div className="od-two-col">
                      <Select label="Room Type" value={newFee.roomType} onChange={(e) => setNewFee((p) => ({ ...p, roomType: e.target.value }))}>
                        <option value="double">double</option>
                        <option value="triple">triple</option>
                      </Select>
                      <Input
                        label="Tariff (INR)"
                        type="number"
                        mono
                        value={newFee.amountInr}
                        onChange={(e) => setNewFee((p) => ({ ...p, amountInr: e.target.value }))}
                      />
                    </div>
                    <Button type="submit" size="sm">Save Fee Structure</Button>
                  </form>

                  <Table headers={['Round', 'Hostel', 'Type', 'Tariff']} caption="Fee structures">
                    {feeStructures.map((fs) => (
                      <TableRow key={fs.id}>
                        <TableCell>{fs.roundName ?? fs.round_name ?? String(fs.roundId).slice(0, 8)}</TableCell>
                        <TableCell>{fs.hostelName ?? fs.hostel_name ?? String(fs.hostelId).slice(0, 8)}</TableCell>
                        <TableCell mono>{fs.roomType ?? fs.room_type}</TableCell>
                        <TableCell mono>₹{Math.round((fs.amountPaise ?? fs.amount_paise ?? 0) / 100).toLocaleString('en-IN')}</TableCell>
                      </TableRow>
                    ))}
                  </Table>
                </CardBody>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Warden Hostel Assignments</CardTitle>
                    <CardDescription>Date-ranged scope controlling GatePass &amp; check-in authority.</CardDescription>
                  </div>
                </CardHeader>
                <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <form onSubmit={handleCreateAssignment} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <div className="od-two-col">
                      <Input
                        label="Warden UUID"
                        value={newAssignment.wardenId}
                        onChange={(e) => setNewAssignment((p) => ({ ...p, wardenId: e.target.value }))}
                        placeholder="Warden user UUID"
                        mono
                      />
                      <Select label="Hostel" value={newAssignment.hostelId} onChange={(e) => setNewAssignment((p) => ({ ...p, hostelId: e.target.value }))}>
                        {hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                      </Select>
                    </div>
                    <div className="od-two-col">
                      <Input label="Start Date" type="date" mono value={newAssignment.startDate} onChange={(e) => setNewAssignment((p) => ({ ...p, startDate: e.target.value }))} />
                      <Input label="End Date" type="date" mono value={newAssignment.endDate} onChange={(e) => setNewAssignment((p) => ({ ...p, endDate: e.target.value }))} />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-body-sm)' }}>
                      <input
                        type="checkbox"
                        checked={newAssignment.isActing}
                        onChange={(e) => setNewAssignment((p) => ({ ...p, isActing: e.target.checked }))}
                      />
                      Acting Warden Cover
                    </label>
                    <Button type="submit" size="sm">Assign Warden</Button>
                  </form>

                  <Table headers={['Warden', 'Hostel', 'Range', 'Role']} caption="Warden assignments">
                    {assignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>{a.wardenName ?? a.warden_name ?? String(a.wardenId).slice(0, 8)}</TableCell>
                        <TableCell>{a.hostelName ?? a.hostel_name ?? String(a.hostelId).slice(0, 8)}</TableCell>
                        <TableCell mono>{String(a.startDate ?? a.start_date).slice(0, 10)} → {String(a.endDate ?? a.end_date).slice(0, 10)}</TableCell>
                        <TableCell>{(a.isActing ?? a.is_acting) ? 'Acting' : 'Primary'}</TableCell>
                      </TableRow>
                    ))}
                  </Table>
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {tab === 'inventory' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Hostel Inventory</CardTitle>
                  <CardDescription>Create and manage campus residence wings.</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <form onSubmit={handleCreateHostel} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-3)', alignItems: 'end' }}>
                  <Input
                    label="Hostel Name"
                    value={newHostel.name}
                    onChange={(e) => setNewHostel((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Satpura-D"
                  />
                  <Select
                    label="Type"
                    value={newHostel.type}
                    onChange={(e) => setNewHostel((p) => ({ ...p, type: e.target.value }))}
                  >
                    <option value="boys">boys</option>
                    <option value="girls">girls</option>
                  </Select>
                  <Input
                    label="Address"
                    value={newHostel.address}
                    onChange={(e) => setNewHostel((p) => ({ ...p, address: e.target.value }))}
                    placeholder="West Quad"
                  />
                  <Button type="submit" size="md">
                    <Plus size={14} aria-hidden="true" />
                    Add Hostel
                  </Button>
                </form>

                <Table headers={['Name', 'Type', 'Address', 'Occupancy']} caption="Hostel inventory">
                  {hostels.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell label="Name" mono>{h.name}</TableCell>
                      <TableCell label="Type">{h.type}</TableCell>
                      <TableCell label="Address">{h.address ?? '-'}</TableCell>
                      <TableCell label="Occupancy" mono>{h.occupied ?? 0}/{h.capacity ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Floors, Rooms &amp; Beds Manager</CardTitle>
                  <CardDescription>Add floors/rooms/beds or toggle bed maintenance status (available ↔ blocked).</CardDescription>
                </div>
                {hostels.length > 0 && (
                  <Select
                    label="Active Hostel"
                    value={inventoryHostelId}
                    onChange={(e) => {
                      setInventoryHostelId(e.target.value);
                      loadInventoryForHostel(e.target.value);
                    }}
                  >
                    {hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </Select>
                )}
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-4)' }}>
                  <form onSubmit={handleCreateFloor} style={{ display: 'flex', gap: '8px', alignItems: 'end' }}>
                    <Input label="Floor Number" type="number" min="1" mono value={newFloor.floorNumber} onChange={(e) => setNewFloor((p) => ({ ...p, hostelId: inventoryHostelId, floorNumber: e.target.value }))} />
                    <Button type="submit" size="sm">Add Floor</Button>
                  </form>

                  <form onSubmit={handleCreateRoom} style={{ display: 'flex', gap: '8px', alignItems: 'end', flexWrap: 'wrap' }}>
                    <Select label="Floor" value={newRoom.floorId || inventoryData.floors[0]?.id || ''} onChange={(e) => setNewRoom((p) => ({ ...p, floorId: e.target.value }))}>
                      {inventoryData.floors.map((f) => <option key={f.id} value={f.id}>Fl {f.floorNumber}</option>)}
                    </Select>
                    <Input label="Room #" value={newRoom.roomNumber} onChange={(e) => setNewRoom((p) => ({ ...p, roomNumber: e.target.value }))} placeholder="B-305" mono />
                    <Select label="Type" value={newRoom.type} onChange={(e) => setNewRoom((p) => ({ ...p, type: e.target.value }))}>
                      <option value="double">double</option>
                      <option value="triple">triple</option>
                    </Select>
                    <Button type="submit" size="sm">Add Room</Button>
                  </form>

                  <form onSubmit={handleCreateBed} style={{ display: 'flex', gap: '8px', alignItems: 'end', flexWrap: 'wrap' }}>
                    <Select label="Room" value={newBed.roomId || inventoryData.rooms[0]?.id || ''} onChange={(e) => setNewBed((p) => ({ ...p, roomId: e.target.value }))}>
                      {inventoryData.rooms.map((r) => <option key={r.id} value={r.id}>{r.roomNumber}</option>)}
                    </Select>
                    <Input label="Bed Label" value={newBed.label} onChange={(e) => setNewBed((p) => ({ ...p, label: e.target.value }))} placeholder="C" mono />
                    <Button type="submit" size="sm">Add Bed</Button>
                  </form>
                </div>

                <Table headers={['Room', 'Bed Code', 'Status', 'Action']} caption="Hostel beds inventory">
                  {inventoryData.rooms.flatMap((r) =>
                    (r.beds ?? []).map((b) => (
                      <TableRow key={b.id}>
                        <TableCell mono>{r.roomNumber} (Fl {r.floorNumber})</TableCell>
                        <TableCell mono>{b.code}</TableCell>
                        <TableCell><StatusBadge status={b.status} /></TableCell>
                        <TableCell align="right">
                          {['available', 'blocked'].includes(b.status) && (
                            <Button size="xs" variant="secondary" onClick={() => handleToggleBedStatus(b)}>
                              {b.status === 'blocked' ? 'Mark Available' : 'Block Maintenance'}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </Table>
              </CardBody>
            </Card>
          </div>
        )}

        {tab === 'rules' && (
          <div className="od-dashboard-split">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>GatePass Pass-Free Windows</CardTitle>
                  <CardDescription>Configure global or hostel-specific pass-free hours.</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <form onSubmit={handleSaveRule} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <div className="od-two-col">
                    <Select label="Hostel Scope" value={ruleForm.hostelId} onChange={(e) => setRuleForm((p) => ({ ...p, hostelId: e.target.value }))}>
                      <option value="">Global Default</option>
                      {hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </Select>
                    <Select label="Day Class" value={ruleForm.dayClass} onChange={(e) => setRuleForm((p) => ({ ...p, dayClass: e.target.value }))}>
                      <option value="weekday">weekday</option>
                      <option value="weekend">weekend</option>
                      <option value="holiday">holiday</option>
                    </Select>
                  </div>
                  <div className="od-two-col">
                    <Input label="Pass-Free From (HH:MM)" value={ruleForm.passFreeFrom} onChange={(e) => setRuleForm((p) => ({ ...p, passFreeFrom: e.target.value }))} placeholder="08:00" mono />
                    <Input label="Pass-Free To (HH:MM)" value={ruleForm.passFreeTo} onChange={(e) => setRuleForm((p) => ({ ...p, passFreeTo: e.target.value }))} placeholder="18:00" mono />
                  </div>
                  <Button type="submit" size="sm">Save Rule</Button>
                </form>

                <Table headers={['Scope', 'Day Class', 'Window']} caption="GatePass rules">
                  {gatepassRules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.hostelName || 'Global Default'}</TableCell>
                      <TableCell mono>{r.dayClass}</TableCell>
                      <TableCell mono>{r.passFreeFrom && r.passFreeTo ? `${r.passFreeFrom} – ${r.passFreeTo}` : 'Pass always required'}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Campus Holidays</CardTitle>
                  <CardDescription>Dates marked as holiday evaluate holiday GatePass rules.</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <form onSubmit={handleCreateHoliday} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <div className="od-two-col">
                    <Input label="Date" type="date" mono value={holidayForm.date} onChange={(e) => setHolidayForm((p) => ({ ...p, date: e.target.value }))} required />
                    <Input label="Holiday Name" value={holidayForm.name} onChange={(e) => setHolidayForm((p) => ({ ...p, name: e.target.value }))} placeholder="Winter Break" required />
                  </div>
                  <Button type="submit" size="sm">Add Holiday</Button>
                </form>

                <Table headers={['Date', 'Holiday', 'Action']} caption="Campus holidays">
                  {holidays.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell mono>{String(h.date).slice(0, 10)}</TableCell>
                      <TableCell>{h.name}</TableCell>
                      <TableCell align="right">
                        <Button size="xs" variant="danger" onClick={() => handleDeleteHoliday(h.id)}>
                          Remove
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </Table>
              </CardBody>
            </Card>
          </div>
        )}

        {tab === 'audit' && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Immutable Audit Ledger</CardTitle>
                <CardDescription>Manual overrides, profile merges, and CSV exports are permanently retained.</CardDescription>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <Input
                  label="Filter Entity Type"
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                  placeholder="e.g. gatepass, user, scan"
                  mono
                />
                <Badge variant="purple">10y / Permanent</Badge>
              </div>
            </CardHeader>
            <CardBody style={{ padding: 0 }}>
              {auditLogs.length === 0 ? (
                <EmptyState icon={<ShieldAlert size={24} />} title="No audit events yet" description="Admin actions and manual guard entries appear here." />
              ) : (
                <Table
                  headers={['Action', 'Entity', 'Actor', 'Manual', 'Timestamp']}
                  caption="Immutable audit ledger"
                >
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell label="Action" mono>{log.action}</TableCell>
                      <TableCell label="Entity" mono>{log.entityType}:{String(log.entityId).slice(0, 8)}</TableCell>
                      <TableCell label="Actor">{log.actorName ?? log.actorRole ?? 'system'}</TableCell>
                      <TableCell label="Manual">{log.isManualAction ? 'Permanent' : 'Standard'}</TableCell>
                      <TableCell label="Timestamp" mono>{new Date(log.createdAt).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </Table>
              )}
            </CardBody>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'mergeDuplicate'
            ? 'Consolidate duplicate student profiles?'
            : 'Mark user departed and schedule purge?'
        }
        description={
          confirmAction?.type === 'mergeDuplicate'
            ? `This permanently merges bookings, payments, dues, and GatePasses for ${confirmAction.label} and writes an immutable audit log entry.`
            : `User UUID ${confirmAction?.userId ?? ''} will be marked departed, active tokens revoked, and queued for the 30-day retention purge.`
        }
        confirmLabel={confirmAction?.type === 'mergeDuplicate' ? 'Confirm Merge' : 'Mark Departed'}
        confirmVariant="danger"
        loading={busy}
        onConfirm={handleConfirmedAdminAction}
        onCancel={() => setConfirmAction(null)}
      />
    </RoleShell>
  );
}
