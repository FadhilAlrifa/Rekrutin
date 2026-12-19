import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Plus,
  Lock,
  X,
  Trash2,
  CheckCircle2,
  UserCog,
  Briefcase,
  Store,
  Package,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Copy,
  Check,
  User,
  UserX,
  UserCheck,
  Search,
  Monitor,
  Clock,
  MapPin,
  Edit3,
  Landmark,
  Utensils,
  Eye,
  EyeOff,
  KeyRound
} from 'lucide-react';
import { ROLE_META, getRoleLabel } from '../../../utils/roleAccess';
import EnterpriseBranchModal from '../inventory/EnterpriseBranchModal';
import {
  fetchStaffProfiles,
  createSingleEmployeeAccount,
  setEmployeeActiveStatus,
  updateEmployeeProfile,
  updateEmployeePasswordByAdmin,
  deleteEmployeeRole,
  fetchEmployeeLoginSessions,
  validatePersonalEmployeeName,
  formatDisplayUsername,
  usernameToInternalAuthEmail
} from '../../../services/employeeAuditService';

export default function EmployeeModule({
  subscriptionPlan = 'pro',
  onUpgradePlan,
  onRecordAudit,
  isSimulationMode = false,
  activeOutlet = '',
  enterpriseLocations = [],
  extraOutletSlots = 0,
  onUnlockExtraOutletSlot,
  initialShowUnassigned = false,
  onClearInitialShowUnassigned,
  onAddOutletLocation,
  onRenameOutletLocation,
  onDeleteOutletLocation
}) {
  const [employees, setEmployees] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('accounts'); // 'accounts' | 'sessions'
  const [isLoading, setIsLoading] = useState(!isSimulationMode);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDeleteEmp, setConfirmDeleteEmp] = useState(null);
  const [statusModalEmp, setStatusModalEmp] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [editingEmp, setEditingEmp] = useState(null);
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Filter daftar karyawan berdasarkan nama, role, dan status
  const [searchName, setSearchName] = useState('');
  const [roleFilter, setRoleFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState('Semua');
  const [unassignedToggleOverride, setUnassignedToggleOverride] = useState(null);
  const showUnassignedOnly =
    unassignedToggleOverride !== null ? unassignedToggleOverride : Boolean(initialShowUnassigned);
  const setShowUnassignedOnly = (nextVal) => {
    setUnassignedToggleOverride((prev) =>
      typeof nextVal === 'function'
        ? Boolean(nextVal(prev !== null ? prev : Boolean(initialShowUnassigned)))
        : Boolean(nextVal)
    );
  };

  const [newEmployee, setNewEmployee] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'kasir',
    outletName: 'Utama',
    locationId: ''
  });

  const [successMsg, setSuccessMsg] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [deleteError, setDeleteError] = useState(null);
  const [copiedSql, setCopiedSql] = useState(false);
  const [quickOutletName, setQuickOutletName] = useState('');
  const [isCreatingOutlet, setIsCreatingOutlet] = useState(false);
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);

  const RLS_DELETE_SQL = `CREATE POLICY "Allow delete user_roles" ON public.user_roles\nFOR DELETE TO anon, authenticated USING (role <> 'superadmin');`;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(RLS_DELETE_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      setCopiedSql(false);
    }
  };

  const isStarter = subscriptionPlan === 'starter';

  const planScopedEmployees = useMemo(() => {
    if (isStarter) {
      const ownerAcc = employees.find(
        (e) => (e.role || '').toLowerCase() === 'superadmin'
      );
      const kasirAcc =
        employees.find((e) => e.role === 'kasir' && e.isActive !== false) ||
        employees.find((e) => e.role === 'kasir');
      return [ownerAcc, kasirAcc].filter(Boolean);
    }
    if (
      subscriptionPlan === 'enterprise' &&
      showUnassignedOnly
    ) {
      const validLocIds = new Set(enterpriseLocations.map((l) => l.id));
      const validLocNames = new Set(
        enterpriseLocations.map((l) => String(l.name || '').trim().toLowerCase())
      );
      return employees.filter((emp) => {
        if ((emp.role || '').toLowerCase() === 'superadmin') return false;
        const hasValidId = emp.locationId && validLocIds.has(emp.locationId);
        const hasValidName =
          emp.outletName && validLocNames.has(String(emp.outletName).trim().toLowerCase());
        return !hasValidId && !hasValidName;
      });
    }
    if (
      subscriptionPlan === 'enterprise' &&
      activeOutlet &&
      activeOutlet !== 'Semua Cabang (Terpusat)'
    ) {
      const targetLoc = enterpriseLocations.find(
        (l) => String(l.name || '').trim().toLowerCase() === String(activeOutlet).trim().toLowerCase()
      );
      const targetName = String(activeOutlet).trim().toLowerCase();
      return employees.filter((emp) => {
        if ((emp.role || '').toLowerCase() === 'superadmin') return true;
        if (targetLoc?.id && emp.locationId && emp.locationId === targetLoc.id) return true;
        return String(emp.outletName || '').trim().toLowerCase() === targetName;
      });
    }
    return employees;
  }, [employees, isStarter, subscriptionPlan, activeOutlet, enterpriseLocations, showUnassignedOnly]);

  const activeKasirCount = planScopedEmployees.filter(
    (e) => e.role === 'kasir' && e.isActive !== false
  ).length;
  const activeWaiterCount = planScopedEmployees.filter(
    (e) => e.role === 'waiter' && e.isActive !== false
  ).length;
  const activeStockerCount = planScopedEmployees.filter(
    (e) => e.role === 'stocker' && e.isActive !== false
  ).length;
  const activeFinanceCount = planScopedEmployees.filter(
    (e) => e.role === 'finance' && e.isActive !== false
  ).length;
  const inactiveCount = planScopedEmployees.filter((e) => e.isActive === false).length;
  const starterLimitReached = isStarter && activeKasirCount >= 1;

  const refreshEmployees = async () => {
    if (isSimulationMode) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const [empRes, sessionList] = await Promise.all([
      fetchStaffProfiles(),
      fetchEmployeeLoginSessions()
    ]);
    if (empRes.success) setEmployees(empRes.data || []);
    setSessions(sessionList || []);
    setIsLoading(false);
  };

  useEffect(() => {
    let active = true;
    if (isSimulationMode) {
      Promise.resolve().then(() => {
        if (!active) return;
        setEmployees([]);
        setSessions([]);
        setIsLoading(false);
      });
      return () => {
        active = false;
      };
    }
    Promise.all([fetchStaffProfiles(), fetchEmployeeLoginSessions()]).then(
      ([empRes, sessionList]) => {
        if (!active) return;
        if (empRes.success) {
          setEmployees(empRes.data || []);
        }
        setSessions(sessionList || []);
        setIsLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [isSimulationMode]);

  const filteredEmployees = useMemo(() => {
    return planScopedEmployees.filter((emp) => {
      const q = searchName.trim().toLowerCase();
      const matchName =
        !q ||
        (emp.fullName || '').toLowerCase().includes(q) ||
        (emp.email || '').toLowerCase().includes(q);
      const matchRole = roleFilter === 'Semua' || emp.role === roleFilter;
      const matchStatus =
        statusFilter === 'Semua' ||
        (statusFilter === 'active' ? emp.isActive !== false : emp.isActive === false);
      return matchName && matchRole && matchStatus;
    });
  }, [planScopedEmployees, searchName, roleFilter, statusFilter]);

  const filteredSessions = useMemo(() => {
    const isEnterpriseScoped =
      subscriptionPlan === 'enterprise' &&
      activeOutlet &&
      activeOutlet !== 'Semua Cabang (Terpusat)';
    const targetName = String(activeOutlet || '').trim().toLowerCase();
    const targetLocId = isEnterpriseScoped
      ? enterpriseLocations.find(
          (l) => String(l.name || '').trim().toLowerCase() === targetName
        )?.id || ''
      : '';
    return sessions.filter((ses) => {
      if (isStarter && ses.role === 'stocker') return false;
      if (isEnterpriseScoped && (ses.role || '').toLowerCase() !== 'superadmin') {
        const matchLoc =
          (targetLocId && ses.locationId && ses.locationId === targetLocId) ||
          String(ses.outletName || '').trim().toLowerCase() === targetName;
        if (!matchLoc) return false;
      }
      const q = searchName.trim().toLowerCase();
      const matchName =
        !q ||
        (ses.fullName || '').toLowerCase().includes(q) ||
        (ses.email || '').toLowerCase().includes(q);
      const matchRole = roleFilter === 'Semua' || ses.role === roleFilter;
      return matchName && matchRole;
    });
  }, [sessions, isStarter, searchName, roleFilter, subscriptionPlan, activeOutlet, enterpriseLocations]);

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (isStarter && newEmployee.role === 'stocker') {
      setErrorMessage('Peran Stocker Gudang hanya tersedia pada Paket Pro & Enterprise.');
      return;
    }

    if (starterLimitReached) {
      setErrorMessage(
        'Paket Starter dibatasi maksimal 1 akun Kasir aktif. Upgrade ke Paket Pro untuk menambah lebih banyak karyawan.'
      );
      return;
    }

    setIsSubmitting(true);
    let result;
    if (isSimulationMode) {
      const nameValidation = validatePersonalEmployeeName(newEmployee.fullName, employees);
      if (!newEmployee.fullName.trim() || !newEmployee.password) {
        result = { success: false, message: 'Username dan kata sandi wajib diisi.' };
      } else if (!nameValidation.valid) {
        result = { success: false, message: nameValidation.message };
      } else {
        const cleanEmail = usernameToInternalAuthEmail(nameValidation.cleanName);
        const selectedSimLoc =
          enterpriseLocations.find((l) => l.id === newEmployee.locationId) ||
          (newEmployee.role === 'kasir' || newEmployee.role === 'finance'
            ? enterpriseLocations.find((l) => l.type === 'outlet')
            : null);
        const createdEmp = {
          id: `SIM-EMP-${Date.now()}`,
          email: cleanEmail,
          username: nameValidation.cleanName,
          role: newEmployee.role,
          fullName: nameValidation.cleanName,
          outletName: selectedSimLoc?.name || 'Utama',
          locationId: selectedSimLoc?.id || '',
          locationType:
            newEmployee.role === 'kasir' || newEmployee.role === 'finance'
              ? 'outlet'
              : selectedSimLoc?.type || '',
          isActive: true,
          status: 'active',
          deactivatedAt: null,
          deactivatedReason: ''
        };
        setEmployees((prev) => [...prev, createdEmp]);
        result = { success: true, employee: createdEmp };
      }
    } else {
      const selectedLoc =
        enterpriseLocations.find((l) => l.id === newEmployee.locationId) ||
        enterpriseLocations.find((l) => l.type === 'outlet') ||
        null;
      if (
        subscriptionPlan === 'enterprise' &&
        enterpriseLocations.length > 0 &&
        (newEmployee.role === 'stocker' ||
          newEmployee.role === 'kasir' ||
          newEmployee.role === 'finance') &&
        !newEmployee.locationId
      ) {
        setErrorMessage(
          newEmployee.role === 'stocker'
            ? 'Pilih penempatan Stocker terlebih dahulu: Gudang Pusat (Warehouse) atau Cabang (Outlet).'
            : `Pilih cabang tugas untuk ${
                newEmployee.role === 'finance' ? 'Finance' : 'Kasir'
              } terlebih dahulu.`
        );
        setIsSubmitting(false);
        return;
      }
      const resolvedLocType =
        newEmployee.role === 'kasir' || newEmployee.role === 'finance'
          ? 'outlet'
          : selectedLoc?.type || 'outlet';
      result = await createSingleEmployeeAccount({
        username: newEmployee.fullName,
        password: newEmployee.password,
        role: newEmployee.role,
        fullName: newEmployee.fullName,
        outletName: selectedLoc?.name || newEmployee.outletName || 'Utama',
        locationId: selectedLoc?.id || '',
        locationType: resolvedLocType,
        existingEmployees: employees
      });
    }

    if (result.success) {
      await onRecordAudit?.({
        actionType: 'Account Status',
        entityType: 'employee',
        entityId: result.employee?.id || newEmployee.fullName,
        entityName: result.employee?.fullName || newEmployee.fullName,
        beforeValue: 'Belum Terdaftar',
        afterValue: `Aktif (${getRoleLabel(newEmployee.role)})`,
        deltaLabel: '1 Akun = 1 Karyawan',
        reason: `Registrasi akun karyawan ${newEmployee.fullName.trim()}`
      });

      await refreshEmployees();
      setSuccessMsg(
        `Akun karyawan "${result.employee?.fullName || newEmployee.fullName}" berhasil didaftarkan!`
      );
      setNewEmployee({
        fullName: '',
        email: '',
        password: '',
        role: 'kasir',
        outletName: 'Utama'
      });
      setIsModalOpen(false);
      setTimeout(() => setSuccessMsg(''), 3500);
    } else {
      setErrorMessage(result.message || 'Gagal menambahkan karyawan. Periksa username atau password.');
    }

    setIsSubmitting(false);
  };

  const handleConfirmToggleStatus = async (e) => {
    e.preventDefault();
    if (!statusModalEmp) return;
    const emp = statusModalEmp;
    const targetActive = emp.isActive === false;

    const result = isSimulationMode
      ? {
          success: true,
          reason:
            statusReason.trim() ||
            (targetActive ? 'Diaktifkan kembali oleh Admin' : 'Dinonaktifkan oleh Admin')
        }
      : await setEmployeeActiveStatus(emp, targetActive, statusReason);
    if (isSimulationMode && result.success) {
      setEmployees((prev) =>
        prev.map((item) =>
          (item.id || item.email) === (emp.id || emp.email)
            ? {
                ...item,
                isActive: targetActive,
                status: targetActive ? 'active' : 'inactive',
                deactivatedReason: targetActive ? '' : result.reason
              }
            : item
        )
      );
    }
    if (!result.success) {
      setDeleteError({
        email: emp.email,
        code: result.code,
        message: result.message
      });
      setStatusModalEmp(null);
      return;
    }

    await onRecordAudit?.({
      actionType: 'Account Status',
      entityType: 'employee',
      entityId: emp.id || emp.email,
      entityName: emp.fullName || emp.email,
      beforeValue: targetActive ? 'Nonaktif' : 'Aktif',
      afterValue: targetActive ? 'Aktif' : 'Nonaktif / Resign',
      deltaLabel: getRoleLabel(emp.role),
      reason: result.reason
    });

    await refreshEmployees();
    setStatusModalEmp(null);
    setStatusReason('');
    setSuccessMsg(
      targetActive
        ? `Akun ${emp.fullName} telah diaktifkan kembali.`
        : `Akun ${emp.fullName} dinonaktifkan. Seluruh riwayat audit & transaksi tetap tersimpan aman.`
    );
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleOpenEditEmployee = (emp) => {
    setEditError('');
    setEditingEmp({
      ...emp,
      editFullName: emp.fullName || '',
      editRole: emp.role || 'kasir',
      editOutlet: emp.outletName || 'Utama',
      editLocationId: emp.locationId || '',
      editLocationType: emp.locationType || '',
      editPassword: '',
      editPasswordConfirm: '',
      showEditPassword: false
    });
  };

  const handleSaveEditEmployee = async (e) => {
    e.preventDefault();
    if (!editingEmp) return;
    setEditError('');

    const isSuperadminTarget = (editingEmp.role || '').toLowerCase() === 'superadmin';
    if (isStarter && !isSuperadminTarget && editingEmp.editRole === 'stocker') {
      setEditError('Jabatan Stocker Gudang memerlukan Paket Pro / Enterprise.');
      return;
    }

    const nextPassword = String(editingEmp.editPassword || '').trim();
    const confirmPassword = String(editingEmp.editPasswordConfirm || '').trim();
    const wantsPasswordChange = !isSuperadminTarget && nextPassword.length > 0;
    if (wantsPasswordChange) {
      if (nextPassword.length < 6) {
        setEditError('Kata sandi baru minimal 6 karakter.');
        return;
      }
      if (nextPassword !== confirmPassword) {
        setEditError('Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
    }

    const matchedEditLoc =
      enterpriseLocations.find((l) => l.id === editingEmp.editLocationId) || null;
    const resolvedEditOutlet = matchedEditLoc?.name || editingEmp.editOutlet;
    const resolvedEditLocType =
      editingEmp.editRole === 'kasir'
        ? 'outlet'
        : matchedEditLoc?.type || editingEmp.editLocationType || '';

    setIsSavingEdit(true);
    let result;
    if (isSimulationMode) {
      const nameValidation = validatePersonalEmployeeName(
        editingEmp.editFullName,
        employees,
        editingEmp.email
      );
      if (!nameValidation.valid) {
        result = { success: false, message: nameValidation.message };
      } else {
        const updatedEmp = {
          ...editingEmp,
          fullName: nameValidation.cleanName,
          role: editingEmp.editRole,
          outletName: resolvedEditOutlet,
          locationId: matchedEditLoc?.id || editingEmp.editLocationId || '',
          locationType: resolvedEditLocType
        };
        setEmployees((prev) =>
          prev.map((item) =>
            (item.id || item.email) === (editingEmp.id || editingEmp.email) ? updatedEmp : item
          )
        );
        result = { success: true, employee: updatedEmp };
      }
    } else {
      result = await updateEmployeeProfile({
        employee: editingEmp,
        fullName: editingEmp.editFullName,
        role: editingEmp.editRole,
        outletName: resolvedEditOutlet,
        locationId: matchedEditLoc?.id || editingEmp.editLocationId || '',
        locationType: resolvedEditLocType,
        existingEmployees: employees
      });

      if (result.success && wantsPasswordChange) {
        const pwdRes = await updateEmployeePasswordByAdmin({
          employee: result.employee || editingEmp,
          newPassword: nextPassword,
          fullName: result.employee?.fullName || editingEmp.editFullName,
          role: editingEmp.editRole,
          outletName: resolvedEditOutlet,
          locationId: matchedEditLoc?.id || editingEmp.editLocationId || '',
          locationType: resolvedEditLocType
        });
        if (!pwdRes.success) {
          result = { success: false, message: pwdRes.message };
        } else if (pwdRes.employee) {
          result = { ...result, employee: pwdRes.employee, passwordUpdated: true };
        }
      }
    }

    if (result.success && isSimulationMode && wantsPasswordChange) {
      result = { ...result, passwordUpdated: true };
    }

    if (!result.success) {
      setEditError(result.message || 'Gagal memperbarui data karyawan.');
      setIsSavingEdit(false);
      return;
    }

    await onRecordAudit?.({
      actionType: 'Account Status',
      entityType: 'employee',
      entityId: result.employee?.id || editingEmp.id || editingEmp.email,
      entityName: result.employee.fullName,
      beforeValue: `${editingEmp.fullName || editingEmp.email} (${getRoleLabel(editingEmp.role)} • ${editingEmp.outletName})`,
      afterValue: `${result.employee.fullName} (${getRoleLabel(result.employee.role)} • ${result.employee.outletName})${
        result.passwordUpdated ? ' • Password Diperbarui' : ''
      }`,
      deltaLabel: result.passwordUpdated
        ? 'Pembaruan Profil & Kata Sandi'
        : 'Pembaruan Profil Karyawan',
      reason: result.passwordUpdated
        ? 'Edit profil dan perubahan kata sandi karyawan oleh Admin'
        : 'Edit nama lengkap, jabatan, atau penempatan outlet karyawan'
    });

    await refreshEmployees();
    setIsSavingEdit(false);
    setEditingEmp(null);
    setSuccessMsg(
      result.passwordUpdated
        ? `Profil & kata sandi baru "${result.employee.fullName}" berhasil diperbarui!`
        : `Profil karyawan "${result.employee.fullName}" berhasil diperbarui!`
    );
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteEmp) return;
    const emp = confirmDeleteEmp;

    if ((emp.role || '').toLowerCase() === 'superadmin') {
      setConfirmDeleteEmp(null);
      setDeleteError({
        email: emp.email,
        code: 'PROTECTED_ROLE',
        message: 'Akun Superadmin dilindungi dan tidak dapat dihapus.'
      });
      return;
    }

    setDeletingId(emp.id || emp.email);
    setDeleteError(null);

    let result;
    if (isSimulationMode) {
      setEmployees((prev) =>
        prev.filter((item) => (item.id || item.email) !== (emp.id || emp.email))
      );
      result = { success: true };
    } else {
      result = await deleteEmployeeRole(emp.id, emp.email, emp.role);
    }

    if (result.success) {
      await onRecordAudit?.({
        actionType: 'Account Status',
        entityType: 'employee',
        entityId: emp.id || emp.email,
        entityName: emp.fullName || emp.email,
        beforeValue: emp.isActive === false ? 'Nonaktif' : 'Aktif',
        afterValue: 'Akses Dihapus',
        reason: 'Penghapusan akun role oleh Admin'
      });
      await refreshEmployees();
      setConfirmDeleteEmp(null);
      setSuccessMsg(`Akses akun ${emp.fullName} (${emp.email}) berhasil dihapus permanen.`);
      setTimeout(() => setSuccessMsg(''), 3500);
    } else {
      setDeleteError({
        email: emp.email,
        code: result.code,
        message: result.message || 'Gagal menghapus karyawan dari database.'
      });
    }

    setDeletingId(null);
  };

  const formatDateTime = (iso) => {
    if (!iso) return '-';
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderEnterpriseLocationPicker = ({ role, locationId, onSelectLocation }) => {
    if (subscriptionPlan !== 'enterprise' || enterpriseLocations.length === 0) return null;
    if (role !== 'stocker' && role !== 'kasir' && role !== 'finance') return null;

    const warehouseLoc = enterpriseLocations.find((l) => l.type === 'warehouse') || null;
    const outletLocs = enterpriseLocations.filter((l) => l.type === 'outlet');
    const selectedLoc = enterpriseLocations.find((l) => l.id === locationId) || null;
    const isWarehouseSelected = selectedLoc?.type === 'warehouse';
    const isOutletSelected = selectedLoc?.type === 'outlet';

    const handleQuickCreateOutlet = async () => {
      const clean = quickOutletName.trim();
      if (!clean || !onAddOutletLocation) return;
      setIsCreatingOutlet(true);
      try {
        const created = await onAddOutletLocation(clean);
        setQuickOutletName('');
        if (created) onSelectLocation(created);
      } finally {
        setIsCreatingOutlet(false);
      }
    };

    return (
      <div className="mt-3 space-y-2.5">
        <label className="block text-xs font-bold text-[#141414]">
          {role === 'stocker'
            ? 'Pilih Tugas & Lokasi Stocker (Wajib)'
            : role === 'finance'
            ? 'Pilih Cabang Tugas Finance (Enterprise)'
            : 'Pilih Cabang Tugas Kasir (Enterprise)'}
        </label>

        {role === 'stocker' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {warehouseLoc && (
                <button
                  type="button"
                  onClick={() => onSelectLocation(warehouseLoc)}
                  className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                    isWarehouseSelected
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414] shadow-sm'
                      : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141414]">
                      <Package size={14} className="text-[#D97706]" />
                      Stocker Gudang Pusat
                    </span>
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#141414] text-[#F59E0B]">
                      WAREHOUSE
                    </span>
                  </div>
                  <p className="text-[10px] leading-relaxed text-[#52525B]">
                    Atur barang masuk Gudang Pusat &amp; kirim stok ke cabang-cabang.
                  </p>
                </button>
              )}

              <button
                type="button"
                disabled={outletLocs.length === 0}
                onClick={() => {
                  if (outletLocs.length > 0) {
                    onSelectLocation(isOutletSelected && selectedLoc ? selectedLoc : outletLocs[0]);
                  }
                }}
                className={`p-3 rounded-xl border-2 text-left transition-all ${
                  outletLocs.length === 0
                    ? 'bg-zinc-100 border-zinc-200 text-zinc-400 cursor-not-allowed opacity-75'
                    : isOutletSelected
                    ? 'bg-emerald-50 border-emerald-500 text-[#141414] shadow-sm cursor-pointer'
                    : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#141414]">
                    <Store size={14} className="text-emerald-600" />
                    Stocker Cabang
                  </span>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-700 text-white">
                    OUTLET
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-[#52525B]">
                  {outletLocs.length === 0
                    ? 'Buat cabang dulu di bawah sebelum mendaftarkan Stocker Cabang.'
                    : 'Konfirmasi kiriman dari Gudang Pusat & kelola stok cabang.'}
                </p>
              </button>
            </div>

            {isOutletSelected && outletLocs.length > 0 && (
              <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-2.5">
                <p className="text-[10px] font-bold text-[#52525B] mb-1.5">
                  Pilih Cabang Spesifik:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {outletLocs.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => onSelectLocation(loc)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        selectedLoc?.id === loc.id
                          ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                          : 'bg-white text-[#52525B] border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      <MapPin size={11} />
                      {loc.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : outletLocs.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {outletLocs.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => onSelectLocation(loc)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  selectedLoc?.id === loc.id
                    ? 'bg-[#141414] text-[#F59E0B] border-[#141414]'
                    : 'bg-[#FAFAFA] text-[#52525B] border-zinc-200 hover:bg-zinc-100'
                }`}
              >
                <Store size={13} />
                {loc.name}
              </button>
            ))}
          </div>
        ) : null}

        {outletLocs.length === 0 && onAddOutletLocation && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
            <p className="text-[11px] font-bold text-amber-950">
              Belum ada cabang outlet yang dibuat. Buat cabang pertama Anda di sini:
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Nama cabang (mis. Cabang Sudirman)"
                value={quickOutletName}
                onChange={(e) => setQuickOutletName(e.target.value)}
                className="flex-1 bg-white border border-amber-300 rounded-lg px-3 py-1.5 text-xs font-bold text-[#141414]"
              />
              <button
                type="button"
                disabled={!quickOutletName.trim() || isCreatingOutlet}
                onClick={handleQuickCreateOutlet}
                className="px-3 py-1.5 rounded-lg bg-[#141414] text-[#F59E0B] text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isCreatingOutlet ? 'Menyimpan...' : '+ Buat Cabang'}
              </button>
            </div>
          </div>
        )}

        <div
          className={`rounded-xl px-3 py-2 text-[11px] border flex items-center gap-2 ${
            selectedLoc
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <Monitor size={14} className="shrink-0" />
          <span>
            {selectedLoc ? (
              <>
                Saat login, akun ini otomatis masuk ke:{' '}
                <strong>
                  {role === 'finance'
                    ? `Laporan Keuangan & Analisis (${selectedLoc.name})`
                    : selectedLoc.type === 'warehouse'
                    ? `Dashboard Gudang Pusat (${selectedLoc.name})`
                    : role === 'kasir'
                    ? `POS Kasir (${selectedLoc.name})`
                    : `Dashboard Stok Cabang (${selectedLoc.name})`}
                </strong>
              </>
            ) : (
              'Belum dipilih — klik salah satu kartu lokasi di atas sebelum menyimpan.'
            )}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-16">
      {/* HEADER */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-[#E5E5E5]">
        <div className="space-y-1 min-w-0 flex-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#141414]">
            Kelola Karyawan &amp; Sesi
          </h1>
          <p className="text-xs font-medium text-[#52525B] max-w-xl leading-relaxed">
            Setiap kasir, pelayan, dan petugas gudang punya akun dengan <strong>nama lengkap masing-masing</strong> supaya setiap transaksi dan perubahan stok tercatat jelas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          <div className="flex items-center bg-zinc-200/70 p-1 rounded-xl overflow-x-auto hide-scrollbar max-w-full">
            <button
              type="button"
              onClick={() => setActiveSubTab('accounts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                activeSubTab === 'accounts'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              Daftar Akun ({planScopedEmployees.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('sessions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                activeSubTab === 'sessions'
                  ? 'bg-[#141414] text-[#F59E0B]'
                  : 'text-[#52525B] hover:text-[#141414]'
              }`}
            >
              Sesi Login ({sessions.length})
            </button>
          </div>

          <button
            type="button"
            onClick={refreshEmployees}
            disabled={isLoading}
            className="bg-white hover:bg-zinc-100 border border-zinc-200 text-[#141414] font-bold text-xs px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
            title="Sinkronkan ulang daftar akun & sesi dari database"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Muat Ulang</span>
          </button>

          {subscriptionPlan === 'enterprise' && showUnassignedOnly && (
            <button
              type="button"
              onClick={() => {
                setShowUnassignedOnly(false);
                onClearInitialShowUnassigned?.();
              }}
              className="bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 font-extrabold text-xs px-3.5 py-2.5 rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>Filter: Belum Ditempatkan</span>
              <X size={13} />
            </button>
          )}

          {starterLimitReached && onUpgradePlan ? (
            <button
              onClick={() => onUpgradePlan('pro')}
              className="bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-5 py-2.5 rounded-xl shadow-sm flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Lock size={14} /> Upgrade ke Pro (Tambah Karyawan)
            </button>
          ) : (
            <button
              onClick={() => {
                setErrorMessage('');
                setIsModalOpen(true);
              }}
              className="bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] font-extrabold text-xs px-5 py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95"
            >
              <Plus size={16} /> Tambah Karyawan
            </button>
          )}
        </div>
      </div>

      {/* Ringkasan Kuota & Peran Staf (2x3 Mobile • 3x2 Tablet • 6x1 Desktop — Tanpa Kartu Yatim) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] truncate">
            Total Akun
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1.5">
            {planScopedEmployees.length}
            {isStarter && <span className="text-xs font-semibold text-[#52525B] ml-1">/ 2 Maks</span>}
          </p>
        </div>
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#D97706] truncate">
            Kasir Aktif
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1.5">
            {activeKasirCount}
            {isStarter && <span className="text-xs font-semibold text-[#52525B] ml-1">/ 1 Maks</span>}
          </p>
        </div>
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#52525B] truncate">
            Stocker Aktif
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1.5">
            {isStarter ? (
              <span className="text-[11px] font-bold text-[#B45309] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                <Lock size={10} /> Pro
              </span>
            ) : (
              activeStockerCount
            )}
          </p>
        </div>
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-sky-700 truncate">
            Waiter Aktif
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1.5">
            {activeWaiterCount}
          </p>
        </div>
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 truncate">
            Finance Aktif
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-[#141414] mt-1.5">
            {activeFinanceCount}
          </p>
        </div>
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 truncate">
            Nonaktif
          </span>
          <p className="text-2xl font-extrabold font-mono tabular-nums text-zinc-600 mt-1.5">
            {inactiveCount}
          </p>
        </div>
      </div>

      {/* Filter Bar Karyawan */}
      <div className="bg-white border border-[#E5E5E5] rounded-2xl p-3 sm:p-3.5 shadow-sm flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Cari nama karyawan atau username..."
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            className="w-full min-h-[38px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl pl-10 pr-4 py-2 text-xs font-semibold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="min-h-[38px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-bold text-[#141414] cursor-pointer"
          >
            <option value="Semua">Semua Role</option>
            <option value="kasir">Kasir</option>
            <option value="waiter">Waiter</option>
            {!isStarter && <option value="stocker">Stocker</option>}
            <option value="finance">Finance</option>
            <option value="superadmin">Admin</option>
          </select>

          {activeSubTab === 'accounts' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[38px] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 text-xs font-bold text-[#141414] cursor-pointer"
            >
              <option value="Semua">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif / Resign</option>
            </select>
          )}
        </div>
      </div>

      {/* BANNER KUOTA STARTER */}
      {isStarter && (
        <div className="bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-bold text-[#141414]">
            <Lock size={15} className="text-[#D97706] shrink-0" />
            <span>
              Kuota Akun Kasir Paket Starter:{' '}
              <strong className="text-[#B45309]">{activeKasirCount} / 1 Kasir</strong> (Peran Stocker
              Gudang terkunci di Paket Starter).
            </span>
          </div>
          {onUpgradePlan && (
            <button
              onClick={() => onUpgradePlan('pro')}
              className="text-[11px] font-extrabold text-[#B45309] hover:underline cursor-pointer shrink-0"
            >
              Buka Full RBAC di Paket Pro →
            </button>
          )}
        </div>
      )}

      {/* SUCCESS & ERROR ALERTS */}
      <AnimatePresence>
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-6 py-4 rounded-2xl flex items-center gap-3 text-sm font-bold shadow-sm"
          >
            <CheckCircle2 size={20} className="text-emerald-600 shrink-0" /> {successMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteError && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-red-50 border border-red-200 text-red-900 p-5 rounded-2xl space-y-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-extrabold">
                    Akun {deleteError.email} tidak berubah di database
                  </p>
                  <p className="text-xs font-medium text-red-800 leading-relaxed">
                    {deleteError.message}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteError(null)}
                className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                aria-label="Tutup pesan error"
              >
                <X size={16} />
              </button>
            </div>

            {(deleteError.code === 'RLS_BLOCKED' || deleteError.code === 'NO_SESSION') && (
              <div className="bg-white border border-red-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-red-700">
                    Jalankan di SQL Editor Supabase agar hapus permanen berfungsi:
                  </p>
                  <button
                    type="button"
                    onClick={handleCopySql}
                    className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#141414] text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedSql ? <Check size={11} className="text-[#F59E0B]" /> : <Copy size={11} />}
                    {copiedSql ? 'Tersalin' : 'Salin SQL'}
                  </button>
                </div>
                <pre className="font-mono text-[11px] text-[#141414] bg-[#FAFAFA] border border-zinc-200 rounded-lg p-2.5 overflow-x-auto select-all">
                  {RLS_DELETE_SQL}
                </pre>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* KONTEN TAB: DAFTAR AKUN VS LOG SESI LOGIN */}
      {activeSubTab === 'accounts' ? (
        <div className="bg-white border border-[#E5E5E5] rounded-2xl shadow-sm overflow-hidden">
          {/* Tampilan Kartu Mobile (< 768px) */}
          <div className="md:hidden divide-y divide-zinc-100">
            {isLoading ? (
              <div className="text-center py-10 text-[#52525B] text-xs font-bold">
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-[#D97706]" />
                  Memuat daftar karyawan...
                </span>
              </div>
            ) : filteredEmployees.length === 0 ? (
              <div className="text-center py-10 text-[#52525B] text-xs font-semibold">
                Tidak ada karyawan sesuai filter.
              </div>
            ) : (
              filteredEmployees.map((emp, index) => {
                const rowKey = emp.id || emp.email || index;
                const isRowDeleting = deletingId === (emp.id || emp.email);
                const isSuperadmin = (emp.role || '').toLowerCase() === 'superadmin';
                const isActive = emp.isActive !== false;
                const roleLabel = isSuperadmin
                  ? 'Admin'
                  : emp.role === 'kasir'
                  ? 'Kasir'
                  : emp.role === 'waiter'
                  ? 'Waiter'
                  : emp.role === 'finance'
                  ? 'Finance'
                  : 'Stocker';

                return (
                  <div
                    key={rowKey}
                    className={`p-4 space-y-3 ${isActive ? 'bg-white' : 'bg-zinc-50/70 opacity-85'}`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-center text-[#141414] shrink-0">
                          <UserCog size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#141414] text-sm truncate">
                            {emp.fullName || formatDisplayUsername(emp.email)}
                          </p>
                          <p className="text-[11px] font-mono text-[#52525B] truncate">
                            @{formatDisplayUsername(emp.email, emp.username || emp.fullName)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-lg font-mono text-[10px] font-bold shrink-0 ${
                          isActive
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                            : 'bg-zinc-100 border border-zinc-300 text-zinc-600'
                        }`}
                      >
                        {isActive ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-lg font-mono text-[10px] font-bold inline-flex items-center gap-1 ${
                          isSuperadmin
                            ? 'bg-[#141414] text-[#F59E0B]'
                            : emp.role === 'kasir'
                            ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                            : emp.role === 'waiter'
                            ? 'bg-sky-50 text-sky-700 border border-sky-200'
                            : emp.role === 'finance'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[#FAFAFA] text-[#141414] border border-zinc-200'
                        }`}
                      >
                        {roleLabel}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditEmployee(emp)}
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-zinc-100 border border-[#E5E5E5] text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 size={12} className="text-[#D97706]" /> Edit
                        </button>
                        {!isSuperadmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setStatusReason('');
                                setStatusModalEmp(emp);
                              }}
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                                isActive
                                  ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              }`}
                            >
                              {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              disabled={isRowDeleting}
                              onClick={() => {
                                setDeleteError(null);
                                setConfirmDeleteEmp(emp);
                              }}
                              className="p-1.5 rounded-xl bg-red-50 border border-red-200 text-red-600 cursor-pointer disabled:opacity-50"
                              aria-label="Hapus karyawan"
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Tampilan Tabel Desktop (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-zinc-200 font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                  <th className="p-4 pl-6 w-12">#</th>
                  <th className="p-4">Username Karyawan</th>
                  <th className="p-4">Jabatan (Role)</th>
                  <th className="p-4">Status Akun</th>
                  <th className="p-4 text-right pr-6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {isLoading ? (
                  <tr>
                    <td colSpan="5" className="text-center py-12 text-[#52525B] text-xs font-bold">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 size={16} className="animate-spin text-[#D97706]" />
                        Memuat daftar karyawan dari database...
                      </span>
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp, index) => {
                    const rowKey = emp.id || emp.email || index;
                    const isRowDeleting = deletingId === (emp.id || emp.email);
                    const isSuperadmin = (emp.role || '').toLowerCase() === 'superadmin';
                    const isActive = emp.isActive !== false;
                    const isWarehouseStocker =
                      emp.role === 'stocker' &&
                      (emp.locationType === 'warehouse' ||
                        String(emp.outletName || '').toLowerCase().includes('warehouse') ||
                        String(emp.outletName || '').toLowerCase().includes('gudang pusat'));
                    const roleLabel = isSuperadmin
                      ? 'Admin'
                      : emp.role === 'kasir'
                      ? subscriptionPlan === 'enterprise' && emp.outletName
                        ? `Kasir • ${emp.outletName}`
                        : 'Kasir'
                      : emp.role === 'waiter'
                      ? subscriptionPlan === 'enterprise' && emp.outletName
                        ? `Waiter • ${emp.outletName}`
                        : 'Waiter'
                      : emp.role === 'finance'
                      ? subscriptionPlan === 'enterprise' && emp.outletName
                        ? `Finance • ${emp.outletName}`
                        : 'Finance'
                      : subscriptionPlan === 'enterprise'
                      ? isWarehouseStocker
                        ? 'Stocker • Gudang Pusat'
                        : `Stocker • ${emp.outletName || 'Outlet'}`
                      : 'Stocker';

                    return (
                      <tr
                        key={rowKey}
                        className={`transition-colors group ${
                          isActive ? 'hover:bg-[#FAFAFA]' : 'bg-zinc-50/70 opacity-80'
                        }`}
                      >
                        <td className="p-4 pl-6 font-mono text-xs font-bold text-[#52525B]">
                          {index + 1}
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-[#FAFAFA] border-zinc-200 text-[#141414]'
                                  : 'bg-zinc-100 border-zinc-200 text-zinc-400'
                              }`}
                            >
                              <UserCog size={18} />
                            </div>
                            <div>
                              <p className="font-extrabold text-[#141414] text-sm">
                                {emp.fullName || formatDisplayUsername(emp.email)}
                              </p>
                              <p className="text-[11px] font-mono text-[#52525B]">
                                @{formatDisplayUsername(emp.email, emp.username || emp.fullName)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg font-mono text-[11px] font-bold inline-flex items-center gap-1.5 ${
                              isSuperadmin
                                ? 'bg-[#141414] text-[#F59E0B] border border-[#141414]'
                                : emp.role === 'kasir'
                                ? 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]'
                                : emp.role === 'waiter'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                : emp.role === 'finance'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-[#FAFAFA] text-[#141414] border border-zinc-200'
                            }`}
                          >
                            {emp.role === 'finance' ? (
                              <Landmark size={12} />
                            ) : emp.role === 'waiter' ? (
                              <Utensils size={12} />
                            ) : (
                              <Briefcase size={12} />
                            )}
                            {roleLabel}
                          </span>
                        </td>
                        <td className="p-4">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-[10px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> AKTIF
                            </span>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-300 text-zinc-600 font-mono text-[10px] font-bold">
                                NONAKTIF / RESIGN
                              </span>
                              {emp.deactivatedReason && (
                                <p className="text-[10px] text-[#52525B] max-w-[180px] truncate">
                                  {emp.deactivatedReason}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-right pr-6">
                          {isSuperadmin ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEditEmployee(emp)}
                                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="Edit Nama / Outlet Admin"
                              >
                                <Edit3 size={13} className="text-[#D97706]" /> Edit
                              </button>
                              <span
                                title="Akun Admin tidak dapat dinonaktifkan atau dihapus"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAFAFA] border border-zinc-200 font-mono text-[10px] font-bold text-[#52525B] select-none"
                              >
                                <Lock size={11} className="text-[#D97706]" /> Dilindungi
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEditEmployee(emp)}
                                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-zinc-100 border border-zinc-200 text-[#141414] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                title="Edit Nama, Jabatan, atau Outlet"
                              >
                                <Edit3 size={13} className="text-[#D97706]" /> Edit
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setStatusReason('');
                                  setStatusModalEmp(emp);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                  isActive
                                    ? 'bg-[#FEF3C7] hover:bg-[#FDE68A] border-[#FDE68A] text-[#B45309]'
                                    : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700'
                                }`}
                                title={
                                  isActive
                                    ? 'Nonaktifkan akun tanpa menghapus riwayat audit'
                                    : 'Aktifkan kembali akun karyawan'
                                }
                              >
                                {isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                                {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setConfirmDeleteEmp(emp);
                                }}
                                disabled={isRowDeleting}
                                className="w-8 h-8 rounded-xl bg-red-50 border border-red-200 text-red-600 hover:bg-red-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                                title="Hapus Permanen"
                              >
                                {isRowDeleting ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
                {!isLoading && filteredEmployees.length === 0 && (
                  <tr>
                    <td colSpan="5" className="text-center py-12 text-[#52525B] text-sm font-medium">
                      Tidak ada karyawan yang sesuai filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#FAFAFA] border-b border-zinc-200 font-mono text-[10px] font-bold text-[#52525B] uppercase tracking-wider">
                  <th className="p-4 pl-6">Username Karyawan</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Perangkat / Browser</th>
                  <th className="p-4">Login → Logout</th>
                  <th className="p-4 text-right pr-6">Status Sesi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {filteredSessions.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="text-center py-12 text-[#52525B] font-medium">
                      Belum ada riwayat sesi login/logout karyawan yang tercatat.
                    </td>
                  </tr>
                ) : (
                  filteredSessions.map((ses) => (
                    <tr key={ses.id} className="hover:bg-[#FAFAFA]">
                      <td className="p-4 pl-6">
                        <p className="font-extrabold text-[#141414]">{ses.fullName}</p>
                        <p className="text-[11px] font-mono text-[#52525B]">
                          @{formatDisplayUsername(ses.email, ses.fullName)}
                        </p>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                            ses.role === 'kasir'
                              ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                              : ses.role === 'waiter'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : ses.role === 'finance'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-[#FAFAFA] text-[#141414] border-zinc-200'
                          }`}
                        >
                          {ses.role === 'kasir'
                            ? 'Kasir'
                            : ses.role === 'waiter'
                            ? 'Waiter'
                            : ses.role === 'stocker'
                            ? 'Stocker'
                            : ses.role === 'finance'
                            ? 'Finance'
                            : 'Admin'}
                        </span>
                      </td>
                      <td className="p-4 font-mono text-[11px] text-[#141414]">
                        <span className="inline-flex items-center gap-1.5">
                          <Monitor size={13} className="text-[#D97706]" />
                          {ses.deviceInfo}
                        </span>
                      </td>
                      <td className="p-4 font-mono text-[11px] text-[#52525B]">
                        <div className="flex items-center gap-1.5">
                          <Clock size={12} className="text-zinc-400" />
                          <span>{formatDateTime(ses.loginAt)}</span>
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-0.5">
                          Logout: {ses.logoutAt ? formatDateTime(ses.logoutAt) : 'Masih Aktif'}
                        </div>
                      </td>
                      <td className="p-4 text-right pr-6">
                        <span
                          className={`inline-block font-mono text-[10px] font-bold px-2.5 py-1 rounded-lg border ${
                            ses.sessionStatus === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : ses.sessionStatus === 'blocked_inactive'
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : 'bg-zinc-100 text-[#52525B] border-zinc-200'
                          }`}
                        >
                          {ses.sessionStatus === 'active'
                            ? 'SEDANG AKTIF'
                            : ses.sessionStatus === 'blocked_inactive'
                            ? 'DITOLAK (NONAKTIF)'
                            : 'LOGOUT'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL EDIT DATA KARYAWAN */}
      <AnimatePresence>
        {editingEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSavingEdit && setEditingEmp(null)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-md bg-white rounded-3xl p-6 border border-zinc-200 shadow-2xl z-10 space-y-4 max-h-[90dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center">
                    <Edit3 size={18} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-[#141414] text-base">
                      Edit Data Karyawan
                    </h3>
                    <p className="text-[11px] text-[#52525B] font-medium">
                      Perbarui username, jabatan, atau kata sandi karyawan.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  className="w-8 h-8 rounded-full bg-[#FAFAFA] hover:bg-zinc-200 border border-zinc-200 flex items-center justify-center text-[#52525B] cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveEditEmployee} className="space-y-4">
                {editError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-bold p-3 rounded-xl">
                    {editError}
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-[#141414] mb-1">
                    Username Karyawan <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: budi_kasir"
                    value={editingEmp.editFullName}
                    onChange={(e) =>
                      setEditingEmp({ ...editingEmp, editFullName: e.target.value })
                    }
                    className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#141414] focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#141414] mb-1">
                    Jabatan (Role)
                  </label>
                  <select
                    value={editingEmp.editRole}
                    disabled={(editingEmp.role || '').toLowerCase() === 'superadmin'}
                    onChange={(e) =>
                      setEditingEmp({ ...editingEmp, editRole: e.target.value })
                    }
                    className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3 py-2.5 text-xs font-bold text-[#141414] disabled:opacity-60"
                  >
                    {(editingEmp.role || '').toLowerCase() === 'superadmin' ? (
                      <option value="superadmin">Admin (Dilindungi)</option>
                    ) : (
                      <>
                        <option value="kasir">Kasir POS</option>
                        <option value="waiter">Waiter / Pelayan</option>
                        <option value="stocker">Stocker Gudang</option>
                        <option value="finance">Finance &amp; Keuangan</option>
                      </>
                    )}
                  </select>
                  {ROLE_META[editingEmp.editRole]?.accessSummary && (
                    <p className="mt-2 text-[11px] text-[#52525B] bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3 py-2 leading-relaxed">
                      <span className="font-bold text-[#141414]">Cakupan Akses: </span>
                      {ROLE_META[editingEmp.editRole].accessSummary}
                    </p>
                  )}
                  {(editingEmp.role || '').toLowerCase() !== 'superadmin' &&
                    renderEnterpriseLocationPicker({
                      role: editingEmp.editRole,
                      locationId: editingEmp.editLocationId,
                      onSelectLocation: (loc) =>
                        setEditingEmp({
                          ...editingEmp,
                          editLocationId: loc.id,
                          editLocationType: loc.type,
                          editOutlet: loc.name
                        })
                    })}
                </div>

                {(editingEmp.role || '').toLowerCase() !== 'superadmin' && (
                  <div className="pt-3 border-t border-zinc-100 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#141414]">
                        <KeyRound size={13} className="text-[#D97706]" />
                        Ubah Kata Sandi (Opsional)
                      </label>
                      <span className="font-mono text-[10px] text-[#52525B]">Min. 6 karakter</span>
                    </div>

                    <div className="relative">
                      <input
                        type={editingEmp.showEditPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Kosongkan jika tidak ganti kata sandi"
                        value={editingEmp.editPassword || ''}
                        onChange={(e) =>
                          setEditingEmp({ ...editingEmp, editPassword: e.target.value })
                        }
                        className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl pl-3.5 pr-10 py-2.5 text-xs font-bold text-[#141414] placeholder:font-medium placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingEmp({
                            ...editingEmp,
                            showEditPassword: !editingEmp.showEditPassword
                          })
                        }
                        aria-label={
                          editingEmp.showEditPassword
                            ? 'Sembunyikan kata sandi'
                            : 'Tampilkan kata sandi'
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg hover:bg-zinc-200/70 text-[#52525B] flex items-center justify-center cursor-pointer"
                      >
                        {editingEmp.showEditPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>

                    {(editingEmp.editPassword || '').length > 0 && (
                      <div>
                        <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                          Konfirmasi Kata Sandi Baru <span className="text-red-600">*</span>
                        </label>
                        <input
                          type={editingEmp.showEditPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          placeholder="Ketik ulang kata sandi baru"
                          value={editingEmp.editPasswordConfirm || ''}
                          onChange={(e) =>
                            setEditingEmp({
                              ...editingEmp,
                              editPasswordConfirm: e.target.value
                            })
                          }
                          className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-[#141414] placeholder:font-medium placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B]"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    disabled={isSavingEdit}
                    onClick={() => setEditingEmp(null)}
                    className="px-4 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs font-bold text-[#52525B] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSavingEdit ? (
                      <>
                        <Loader2 size={14} className="animate-spin" /> Menyimpan...
                      </>
                    ) : (
                      <>
                        <Check size={14} /> Simpan Perubahan
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL NONAKTIFKAN / AKTIFKAN KARYAWAN (ARSIp AUDIT AMAN) */}
      <AnimatePresence>
        {statusModalEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setStatusModalEmp(null)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-md bg-white rounded-2xl p-6 border border-zinc-200 shadow-2xl z-10 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shrink-0">
                  {statusModalEmp.isActive === false ? <UserCheck size={18} /> : <UserX size={18} />}
                </div>
                <div>
                  <h3 className="font-extrabold text-[#141414] text-base">
                    {statusModalEmp.isActive === false
                      ? `Aktifkan Kembali "${statusModalEmp.fullName}"?`
                      : `Nonaktifkan Akun "${statusModalEmp.fullName}"?`}
                  </h3>
                  <p className="text-xs text-[#52525B] mt-1 leading-relaxed">
                    {statusModalEmp.isActive === false
                      ? 'Karyawan akan diizinkan kembali masuk menggunakan akun pribadinya.'
                      : 'Karyawan tidak dapat lagi login, namun seluruh riwayat transaksi POS dan mutasi stok atas nama karyawan ini tetap terjaga di Audit Trail.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleConfirmToggleStatus} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#141414] mb-1">
                    Alasan / Catatan Status <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      statusModalEmp.isActive === false
                        ? 'Contoh: Kembali bertugas di shift kasir'
                        : 'Contoh: Karyawan resign / mutasi cabang'
                    }
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#141414] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setStatusModalEmp(null)}
                    className="px-4 py-2.5 rounded-xl bg-white border border-zinc-200 text-xs font-bold text-[#52525B] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold cursor-pointer"
                  >
                    {statusModalEmp.isActive === false ? 'Aktifkan Akun' : 'Nonaktifkan Akun'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL KONFIRMASI HAPUS AKUN */}
      <AnimatePresence>
        {confirmDeleteEmp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deletingId && setConfirmDeleteEmp(null)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-full max-w-md bg-white rounded-2xl p-6 border border-zinc-200 shadow-2xl z-10 space-y-5"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div className="space-y-1">
                  <h3 className="font-extrabold text-[#141414] text-base">
                    Cabut Akses &amp; Hapus Akun?
                  </h3>
                  <p className="text-xs text-[#52525B] font-medium leading-relaxed">
                    Untuk karyawan resign/mutasi, disarankan gunakan tombol{' '}
                    <strong>Nonaktifkan</strong>. Menghapus permanen{' '}
                    <strong className="text-[#141414]">
                      {confirmDeleteEmp.fullName} ({confirmDeleteEmp.email})
                    </strong>{' '}
                    akan menghapus kredensial role dari daftar aktif.
                  </p>
                </div>
              </div>

              {deleteError && deleteError.email === confirmDeleteEmp.email && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-red-800 leading-relaxed">
                    {deleteError.message}
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-red-700">
                        SQL Editor Supabase
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySql}
                        className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-lg bg-[#141414] text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSql ? (
                          <Check size={11} className="text-[#F59E0B]" />
                        ) : (
                          <Copy size={11} />
                        )}
                        {copiedSql ? 'Tersalin' : 'Salin SQL'}
                      </button>
                    </div>
                    <pre className="font-mono text-[10px] text-[#141414] bg-white border border-red-200 rounded-lg p-2 overflow-x-auto select-all">
                      {RLS_DELETE_SQL}
                    </pre>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-zinc-100">
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={() => setConfirmDeleteEmp(null)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-xs font-bold text-[#52525B] cursor-pointer transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(deletingId)}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
                >
                  {deletingId ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Menghapus...
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} /> Hapus Permanen
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL TAMBAH KARYAWAN (WAJIB NAMA LENGKAP PRIBADI, TANPA ID EMPLOYEE) */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm cursor-pointer"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 15 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white w-full max-w-lg sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl border border-zinc-200/80 relative z-10 flex flex-col max-h-[90vh] overflow-hidden"
            >
              {/* Header Modal */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-zinc-100 bg-white shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center shadow-sm">
                    <Users size={20} />
                  </div>
                  <div>
                    <h3 className="font-black text-zinc-900 text-lg tracking-tight">
                      Tambah Akun Karyawan
                    </h3>
                    <p className="text-xs font-medium text-zinc-500 mt-0.5">
                      Cukup buat username dan kata sandi agar karyawan mudah login.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-500 hover:text-zinc-900 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleAddEmployee} className="flex flex-col flex-1 overflow-hidden">
                <div className="overflow-y-auto p-6 space-y-4 flex-1">
                  {errorMessage && (
                    <div className="bg-red-50 border border-red-200 text-red-600 text-xs font-bold p-3.5 rounded-xl">
                      {errorMessage}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-600 mb-1.5">
                      Username Karyawan <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Contoh: budi_kasir"
                        value={newEmployee.fullName}
                        onChange={(e) =>
                          setNewEmployee({ ...newEmployee, fullName: e.target.value })
                        }
                        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 pl-11 text-sm text-zinc-900 font-bold placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-600 mb-1.5">
                      Kata Sandi <span className="text-red-600">*</span>
                    </label>
                    <div className="relative">
                      <Lock
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Minimal 6 karakter"
                        value={newEmployee.password}
                        onChange={(e) =>
                          setNewEmployee({ ...newEmployee, password: e.target.value })
                        }
                        className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-4 py-3 pl-11 text-sm text-zinc-900 font-bold placeholder-zinc-400 focus:outline-none focus:bg-white focus:border-[#F59E0B] focus:ring-2 focus:ring-[#F59E0B]/20 transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-zinc-600 mb-2">
                      Pilih Jabatan (Hak Akses Sistem)
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setNewEmployee({ ...newEmployee, role: 'kasir' })}
                        className={`p-3.5 rounded-2xl border-2 text-xs font-extrabold transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer ${
                          newEmployee.role === 'kasir'
                            ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100'
                        }`}
                      >
                        <Store
                          size={20}
                          className={
                            newEmployee.role === 'kasir' ? 'text-[#D97706]' : 'text-zinc-400'
                          }
                        />
                        <span>Kasir POS</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewEmployee({ ...newEmployee, role: 'waiter' })}
                        className={`p-3.5 rounded-2xl border-2 text-xs font-extrabold transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer ${
                          newEmployee.role === 'waiter'
                            ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100'
                        }`}
                      >
                        <Utensils
                          size={20}
                          className={
                            newEmployee.role === 'waiter' ? 'text-[#D97706]' : 'text-zinc-400'
                          }
                        />
                        <span>Waiter / Pelayan</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isStarter) {
                            setErrorMessage(
                              'Jabatan Stocker Gudang memerlukan Paket Pro / Business.'
                            );
                            return;
                          }
                          setNewEmployee({ ...newEmployee, role: 'stocker' });
                        }}
                        className={`p-3.5 rounded-2xl border-2 text-xs font-extrabold transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer relative ${
                          newEmployee.role === 'stocker'
                            ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100'
                        }`}
                      >
                        {isStarter && (
                          <span className="absolute top-1.5 right-1.5 bg-[#141414] text-[#F59E0B] text-[9px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                            <Lock size={9} /> PRO
                          </span>
                        )}
                        <Package
                          size={20}
                          className={
                            newEmployee.role === 'stocker' ? 'text-[#D97706]' : 'text-zinc-400'
                          }
                        />
                        <span>Stocker Gudang</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setNewEmployee({ ...newEmployee, role: 'finance' })}
                        className={`p-3.5 rounded-2xl border-2 text-xs font-extrabold transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer ${
                          newEmployee.role === 'finance'
                            ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#141414]'
                            : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#52525B] hover:bg-zinc-100'
                        }`}
                      >
                        <Landmark
                          size={20}
                          className={
                            newEmployee.role === 'finance' ? 'text-[#D97706]' : 'text-zinc-400'
                          }
                        />
                        <span>Finance</span>
                      </button>
                    </div>

                    {ROLE_META[newEmployee.role]?.accessSummary && (
                      <div className="mt-3 bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl px-3.5 py-2.5 text-[11px] text-[#52525B] leading-relaxed">
                        <span className="font-bold text-[#141414]">
                          Cakupan Akses {getRoleLabel(newEmployee.role)}:{' '}
                        </span>
                        {ROLE_META[newEmployee.role].accessSummary}
                      </div>
                    )}

                    {renderEnterpriseLocationPicker({
                      role: newEmployee.role,
                      locationId: newEmployee.locationId,
                      onSelectLocation: (loc) =>
                        setNewEmployee({
                          ...newEmployee,
                          locationId: loc.id,
                          outletName: loc.name
                        })
                    })}
                  </div>
                </div>

                {/* Footer Modal */}
                <div className="px-6 py-4 bg-[#FAFAFA] border-t border-zinc-200 flex items-center justify-end gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-5 py-3 rounded-xl bg-white border border-zinc-200 hover:bg-zinc-100 text-xs font-bold text-[#52525B] transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-[#141414] text-xs font-extrabold shadow-sm inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {isSubmitting ? 'Memproses...' : 'Simpan & Daftarkan'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <EnterpriseBranchModal
        isOpen={isBranchModalOpen}
        onClose={() => setIsBranchModalOpen(false)}
        locations={enterpriseLocations}
        onAddOutletLocation={onAddOutletLocation}
        onRenameOutletLocation={onRenameOutletLocation}
        onDeleteOutletLocation={onDeleteOutletLocation}
        extraOutletSlots={extraOutletSlots}
        onUnlockExtraOutletSlot={onUnlockExtraOutletSlot}
        isSimulationMode={isSimulationMode}
      />
    </div>
  );
}
