import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, KeyRound, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import StatusBadge from '../../components/common/StatusBadge';
import { formatDate, getErrorMessage } from '../../utils/format';

const profileSchema = z.object({
  full_name: z.string().min(2, 'Full name is required'),
  department: z.string().optional(),
  phone: z.string().optional(),
  bio: z.string().optional(),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: z.string().min(8, 'New password must be at least 8 characters'),
    confirm_password: z.string().min(8, 'Please confirm your new password'),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    values: {
      full_name: user?.full_name || '',
      department: user?.department || '',
      phone: user?.phone || '',
      bio: user?.bio || '',
    },
  });

  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });

  const onSaveProfile = async (values) => {
    setProfileMsg({ type: '', text: '' });
    try {
      await api.patch('/auth/me', values);
      await refreshUser();
      setProfileMsg({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setProfileMsg({ type: 'error', text: getErrorMessage(err) });
    }
  };

  const onChangePassword = async (values) => {
    setPwdMsg({ type: '', text: '' });
    try {
      await api.post('/auth/change-password', {
        current_password: values.current_password,
        new_password: values.new_password,
      });
      passwordForm.reset();
      setPwdMsg({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setPwdMsg({ type: 'error', text: getErrorMessage(err) });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#F4F7F4]">Profile &amp; Security</h1>
        <p className="mt-1 text-sm text-[#9BA39A]">
          Manage your personal details and workspace account password.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#252A24] bg-[#191C19] p-6 shadow-2xs">
          <div className="flex items-center justify-between border-b border-[#252A24] pb-4 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-[#FB7B52]/25 p-2 text-[#C93D3D]">
                <User className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#F4F7F4]">Personal Details</h2>
                <p className="text-xs text-[#8F998E]">Member since {formatDate(user?.created_at)}</p>
              </div>
            </div>
            <StatusBadge value={user?.role} />
          </div>

          {profileMsg.text && (
            <div
              className={`mb-4 flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm ${
                profileMsg.type === 'success'
                  ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/40'
                  : 'bg-rose-950/40 text-rose-200 border border-rose-500/40'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{profileMsg.text}</span>
            </div>
          )}

          <form onSubmit={profileForm.handleSubmit(onSaveProfile)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">Email</label>
              <input
                type="email"
                value={user?.email || ''}
                disabled
                className="mt-1 block w-full rounded-lg border border-[#252A24] bg-[#101110]/70 px-3 py-2 text-sm text-[#8F998E]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">Full Name</label>
              <input
                type="text"
                {...profileForm.register('full_name')}
                className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
              {profileForm.formState.errors.full_name && (
                <p className="mt-1 text-xs text-rose-400">
                  {profileForm.formState.errors.full_name.message}
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#D2D8D1]">Department</label>
                <input
                  type="text"
                  {...profileForm.register('department')}
                  className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#D2D8D1]">Phone</label>
                <input
                  type="text"
                  {...profileForm.register('phone')}
                  className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">Bio</label>
              <textarea
                rows={3}
                {...profileForm.register('bio')}
                className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={profileForm.formState.isSubmitting}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-60"
            >
              {profileForm.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-[#252A24] bg-[#191C19] p-6 shadow-2xs">
          <div className="flex items-center gap-2.5 border-b border-[#252A24] pb-4 mb-5">
            <div className="rounded-lg bg-[#252A24] p-2 text-[#D2D8D1]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#F4F7F4]">Change Password</h2>
              <p className="text-xs text-[#8F998E]">Use at least 8 characters</p>
            </div>
          </div>

          {pwdMsg.text && (
            <div
              className={`mb-4 rounded-lg px-3.5 py-2.5 text-sm ${
                pwdMsg.type === 'success'
                  ? 'bg-emerald-950/40 text-emerald-200 border border-emerald-500/40'
                  : 'bg-rose-950/40 text-rose-200 border border-rose-500/40'
              }`}
            >
              {pwdMsg.text}
            </div>
          )}

          <form onSubmit={passwordForm.handleSubmit(onChangePassword)} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">Current Password</label>
              <input
                type="password"
                {...passwordForm.register('current_password')}
                className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
              {passwordForm.formState.errors.current_password && (
                <p className="mt-1 text-xs text-rose-400">
                  {passwordForm.formState.errors.current_password.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">New Password</label>
              <input
                type="password"
                {...passwordForm.register('new_password')}
                className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
              {passwordForm.formState.errors.new_password && (
                <p className="mt-1 text-xs text-rose-400">
                  {passwordForm.formState.errors.new_password.message}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-[#D2D8D1]">
                Confirm New Password
              </label>
              <input
                type="password"
                {...passwordForm.register('confirm_password')}
                className="mt-1 block w-full rounded-lg border border-[#2F362E] px-3 py-2 text-sm focus:border-[#EC5F4A] focus:outline-none"
              />
              {passwordForm.formState.errors.confirm_password && (
                <p className="mt-1 text-xs text-rose-400">
                  {passwordForm.formState.errors.confirm_password.message}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={passwordForm.formState.isSubmitting}
              className="rounded-lg bg-[#E35252] px-4 py-2 text-sm font-semibold text-white hover:bg-[#C93D3D] disabled:opacity-60"
            >
              {passwordForm.formState.isSubmitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
