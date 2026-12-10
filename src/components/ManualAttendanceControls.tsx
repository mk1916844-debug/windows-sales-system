import React, { useMemo, useState } from 'react';
import { AttendanceRecord, PosUser } from '../types';
import { formatDateTime } from '../utils/format';

interface Props {
  staff: PosUser[];
  records: AttendanceRecord[];
  onClockIn: (employeeId: string) => boolean;
  onClockOut: (attendanceId: string) => boolean;
}

const fieldClass = 'min-w-0 flex-1 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-950 px-3 py-2 text-sm';

export const ManualAttendanceControls: React.FC<Props> = ({ staff, records, onClockIn, onClockOut }) => {
  const [employeeId, setEmployeeId] = useState('');
  const [message, setMessage] = useState('');
  const manualStaff = useMemo(
    () => staff.filter((user) => !user.isOwner && user.loginEnabled === false),
    [staff]
  );
  const activeManualStaff = manualStaff.filter((user) => user.active);
  const manualIds = useMemo(() => new Set(manualStaff.map((user) => user.id)), [manualStaff]);
  const openRecords = records
    .filter((record) => manualIds.has(record.userId) && !record.loggedOutAt)
    .sort((a, b) => b.loggedInAt.localeCompare(a.loggedInAt));

  const clockIn = () => {
    if (!employeeId) return;
    const ok = onClockIn(employeeId);
    setMessage(ok ? 'تم تسجيل الحضور.' : 'تعذر التسجيل؛ قد يكون الموظف حاضرًا بالفعل.');
    if (ok) setEmployeeId('');
  };

  const clockOut = (record: AttendanceRecord) => {
    const ok = onClockOut(record.id);
    setMessage(ok ? `تم تسجيل انصراف ${record.userName}.` : 'تعذر تسجيل الانصراف. حدّث الشاشة وحاول مرة أخرى.');
  };

  return (
    <section className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
      <div>
        <h3 className="font-bold text-amber-950 dark:text-amber-200">تسجيل حضور الموظفين يدويًا</h3>
        <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-200/80">
          اختر موظفًا بلا حساب دخول. يُسجّل النظام اسم من نفّذ الإجراء ووقته.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <select className={fieldClass} value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
          <option value="">اختر الموظف لتسجيل حضوره</option>
          {activeManualStaff.map((user) => <option key={user.id} value={user.id}>{user.displayName}</option>)}
        </select>
        <button type="button" disabled={!employeeId} onClick={clockIn} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
          تسجيل الحضور
        </button>
      </div>
      {activeManualStaff.length === 0 && <p className="text-xs text-stone-600 dark:text-stone-300">لا يوجد موظف يدوي نشط لتسجيل حضور جديد. أضف موظفًا أو أعد تفعيل موظف يدوي.</p>}
      <div className="space-y-2">
        {openRecords.map((record) => (
          <div key={record.id} className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-stone-900 p-3">
            <div className="min-w-0 flex-1 text-sm">
              <strong>{record.userName}</strong>
              <div className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                حاضر منذ {formatDateTime(record.loggedInAt)} · سجّل الحضور: {record.startedByName}
              </div>
            </div>
            <button type="button" onClick={() => clockOut(record)} className="rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-2 text-xs font-bold hover:bg-stone-50 dark:hover:bg-stone-800">
              تسجيل الانصراف
            </button>
          </div>
        ))}
        {openRecords.length === 0 && manualStaff.length > 0 && <p className="rounded-lg bg-white/70 dark:bg-stone-900/60 p-3 text-xs text-stone-600 dark:text-stone-300">لا يوجد موظفون يدويون مسجل حضورهم حاليًا.</p>}
      </div>
      {message && <p aria-live="polite" className="text-xs font-semibold text-stone-700 dark:text-stone-200">{message}</p>}
    </section>
  );
};
