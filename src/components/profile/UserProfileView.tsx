import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardClock,
  Lock,
  ShieldCheck,
  UserPlus,
  X,
  ZoomIn,
} from 'lucide-react';
import { getInitials, getRoleLabel } from '../../lib/caseHelpers';
import {
  useAdminUsersQuery,
  useChangePasswordMutation,
  useProvisionUserMutation,
  useUpdateProfileMutation,
  useUpdateUserRoleMutation,
  useUploadAvatarMutation,
} from '../../services/auth.service';
import { UserProfile, UserRole } from '../../types/acc';

interface UserProfileViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
}

const ALL_ROLES: UserRole[] = [
  'citizen',
  'advocate',
  'investigator',
  'acc_officer',
  'mediator',
  'adt_prosecutor',
  'commissioner',
  'admin',
];

export function UserProfileView({ user, onUserUpdated }: UserProfileViewProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [avatarError, setAvatarError] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Cropper state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1.1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const [cropFileName, setCropFileName] = useState('avatar.png');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Admin staff provisioning & role governance state
  const isAdmin = user.role === 'admin';
  const { data: allUsers = [] } = useAdminUsersQuery(isAdmin);
  const provisionMutation = useProvisionUserMutation();
  const updateRoleMutation = useUpdateUserRoleMutation();
  const changePasswordMutation = useChangePasswordMutation();
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('+254700000000');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<UserRole>('investigator');

  const updateProfileMutation = useUpdateProfileMutation(onUserUpdated);
  const uploadAvatarMutation = useUploadAvatarMutation(onUserUpdated);

  useEffect(() => {
    setAvatarError(false);
  }, [user.avatarUrl]);

  useEffect(() => {
    if (!cropSrc) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      drawCropPreview();
    };
    img.src = cropSrc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropSrc]);

  const drawCropPreview = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 256;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    const minDim = Math.min(img.width, img.height);
    const scale = (size / minDim) * cropZoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const x = (size - drawW) / 2 + cropOffsetX;
    const y = (size - drawH) / 2 + cropOffsetY;

    ctx.drawImage(img, x, y, drawW, drawH);
  };

  useEffect(() => {
    drawCropPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropZoom, cropOffsetX, cropOffsetY]);

  const handleSelectAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropFileName(file.name.replace(/\.[^.]+$/, '') + '.png');
    const reader = new FileReader();
    reader.onload = () => {
      setCropZoom(1.1);
      setCropOffsetX(0);
      setCropOffsetY(0);
      setCropSrc(String(reader.result));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveCroppedAvatar = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await uploadAvatarMutation.mutateAsync({ file: blob, fileName: cropFileName });
        setCropSrc(null);
        setFeedback({ type: 'ok', msg: 'Profile photo cropped and saved securely.' });
      } catch (err) {
        setFeedback({
          type: 'err',
          msg: err instanceof Error ? err.message : 'Unable to upload avatar.',
        });
      }
    }, 'image/png');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await updateProfileMutation.mutateAsync({ fullName, phone });
      setFeedback({ type: 'ok', msg: 'Profile details updated.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to save profile.',
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({ type: 'err', msg: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'err', msg: 'New password and confirmation do not match.' });
      return;
    }
    try {
      const res = await changePasswordMutation.mutateAsync({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setFeedback({ type: 'ok', msg: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to change password.',
      });
    }
  };

  const handleRoleUpdate = async (targetUserId: string, role: UserRole) => {
    setFeedback(null);
    try {
      const res = await updateRoleMutation.mutateAsync({ userId: targetUserId, role });
      setFeedback({
        type: 'ok',
        msg: `Updated ${res.user.fullName} role to ${getRoleLabel(res.user.role)} and recorded security audit event.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to update user role.',
      });
    }
  };

  const handleProvisionStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await provisionMutation.mutateAsync({
        fullName: newStaffName,
        email: newStaffEmail,
        phone: newStaffPhone,
        password: newStaffPassword,
        role: newStaffRole,
      });
      setNewStaffName('');
      setNewStaffEmail('');
      setNewStaffPassword('');
      setFeedback({
        type: 'ok',
        msg: `Provisioned ${getRoleLabel(newStaffRole)} account.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to provision user.',
      });
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'err'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626]'
              : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Profile Header Card */}
      <div className="glass-panel rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="relative">
            <div className="w-20 h-20 rounded-2xl neu-soft bg-[#0B1F3A] text-white font-display text-2xl font-bold flex items-center justify-center overflow-hidden">
              {user.avatarUrl && !avatarError ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  onError={() => setAvatarError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[#C9A227]">{getInitials(user.fullName)}</span>
              )}
            </div>
            <label
              title="Upload and crop profile picture"
              className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full bg-[#0F766E] hover:bg-[#0D625B] text-white flex items-center justify-center cursor-pointer shadow-md border-2 border-white"
            >
              <Camera className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="image/*"
                onChange={handleSelectAvatarFile}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#0F766E] font-semibold">
              <span>{getRoleLabel(user.role)}</span>
              <span>·</span>
              <span>Status: {user.verificationStatus}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">{user.fullName}</h1>
            <div className="text-xs text-[#64748B]">{user.email} · {user.phone}</div>
          </div>
        </div>

        <div className="surface-inset rounded-xl px-4 py-3 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F766E]">
            <Lock className="w-3.5 h-3.5" />
            <span>Encrypted Session &amp; Identity</span>
          </div>
          <div className="text-[#64748B]">
            Role permissions enforced server-side under DPA 2019
          </div>
        </div>
      </div>

      {/* Edit Details + Activity History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-5 surface-card rounded-2xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#0B1F3A] border-b border-[#E2E8F0] pb-3">
            Account Information
          </h2>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm surface-inset rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Mobile Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono surface-inset rounded-xl"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="surface-inset rounded-xl p-3">
              <div className="text-[#64748B]">Assigned Role</div>
              <div className="font-semibold text-[#0B1F3A] mt-0.5">{getRoleLabel(user.role)}</div>
            </div>
            <div className="surface-inset rounded-xl p-3">
              <div className="text-[#64748B]">Verification</div>
              <div className="font-semibold text-[#0F766E] mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{user.verificationStatus}</span>
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="w-full py-2.5 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-xl"
          >
            {updateProfileMutation.isPending ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <ClipboardClock className="w-4 h-4 text-[#0F766E]" />
              <span>Account Activity History</span>
            </h2>
            <div className="divide-y divide-[#E2E8F0] max-h-60 overflow-y-auto pr-1 text-xs">
              {user.activityHistory.map((act) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                  <span className="font-medium text-[#0B1F3A]">{act.action}</span>
                  <span className="font-mono text-[11px] text-[#64748B] shrink-0 tabular-nums">
                    {act.timestamp.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="surface-card rounded-2xl p-6 space-y-4"
          >
            <div className="border-b border-[#E2E8F0] pb-3">
              <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#0F766E]" />
                <span>Update Account Password</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Password updates invalidate cached verification sessions and record an immutable security audit entry.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current Password"
                className="px-3.5 py-2.5 text-xs surface-inset rounded-xl"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New Password (8+ chars)"
                className="px-3.5 py-2.5 text-xs surface-inset rounded-xl"
              />
              <input
                type="password"
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm New Password"
                className="px-3.5 py-2.5 text-xs surface-inset rounded-xl"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap disabled:opacity-60"
              >
                {changePasswordMutation.isPending ? 'Updating Password...' : 'Change Password'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Admin Only: Staff Role Provisioning & RBAC Assignment */}
      {isAdmin && (
        <div className="surface-card rounded-2xl p-6 space-y-5">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#C9A227]" />
              <span>Admin Role &amp; Staff Account Provisioning</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Create verified Commission accounts and manage user roles with real-time security audit tracking.
            </p>
          </div>

          <form onSubmit={handleProvisionStaff} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={newStaffName}
              onChange={(e) => setNewStaffName(e.target.value)}
              placeholder="Full Name"
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            />
            <input
              type="email"
              required
              value={newStaffEmail}
              onChange={(e) => setNewStaffEmail(e.target.value)}
              placeholder="Email (@acc.go.ke)"
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            />
            <select
              value={newStaffRole}
              onChange={(e) => setNewStaffRole(e.target.value as UserRole)}
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            >
              {ALL_ROLES.map((r) => (
                <option key={r} value={r}>
                  {getRoleLabel(r)}
                </option>
              ))}
            </select>
            <input
              type="password"
              required
              minLength={8}
              value={newStaffPassword}
              onChange={(e) => setNewStaffPassword(e.target.value)}
              placeholder="Temp Password (8+)"
              className="px-3 py-2 text-xs surface-inset rounded-xl"
            />
            <button
              type="submit"
              disabled={provisionMutation.isPending}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl whitespace-nowrap"
            >
              {provisionMutation.isPending ? 'Creating...' : 'Create Account'}
            </button>
          </form>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Assigned Role</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {allUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#0B1F3A]">{u.fullName}</td>
                    <td className="py-2.5 px-3 font-mono text-[#475569]">{u.email}</td>
                    <td className="py-2.5 px-3">
                      <select
                        value={u.role}
                        disabled={u.id === user.id || updateRoleMutation.isPending}
                        onChange={(e) => handleRoleUpdate(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] bg-white border border-[#CBD5E1] rounded-lg disabled:opacity-60"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {getRoleLabel(r)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-3">{u.verificationStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Interactive Image Crop Modal */}
      {cropSrc && (
        <div className="fixed inset-0 z-50 bg-[#0B1F3A]/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="font-display text-base font-bold text-[#0B1F3A]">
                Crop Profile Avatar
              </h3>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0B1F3A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center">
              <canvas
                ref={canvasRef}
                className="w-52 h-52 rounded-2xl border-2 border-[#0F766E] bg-[#F8FAFC]"
              />
            </div>

            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="flex items-center gap-1.5 font-semibold text-[#334155] mb-1">
                  <ZoomIn className="w-3.5 h-3.5" />
                  <span>Zoom</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={2.6}
                  step={0.05}
                  value={cropZoom}
                  onChange={(e) => setCropZoom(Number(e.target.value))}
                  className="w-full"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-[#334155]">Horizontal</span>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={cropOffsetX}
                    onChange={(e) => setCropOffsetX(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-[#334155]">Vertical</span>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={cropOffsetY}
                    onChange={(e) => setCropOffsetY(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="px-4 py-2 text-xs font-semibold surface-inset rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploadAvatarMutation.isPending}
                onClick={handleSaveCroppedAvatar}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-xl"
              >
                {uploadAvatarMutation.isPending ? 'Uploading...' : 'Save Avatar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
