"use client";
import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useGlobal } from '@/lib/context/GlobalContext';
import { createSPASassClientAuthenticated as createSPASassClient } from '@/lib/supabase/client';
import { Key, User, CheckCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MFASetup } from '@/components/MFASetup';
import PasswordStrengthIndicator from '@/components/PasswordStrengthIndicator';

export default function UserSettingsPage() {
    const { user } = useGlobal();
    const { t } = useTranslation();
    const [profileLoading, setProfileLoading] = useState(true);
    const [firstname, setFirstname] = useState('');
    const [lastname, setLastname] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [profileSaving, setProfileSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    useEffect(() => {
        async function loadProfile() {
            if (!user?.id) return;
            
            try {
                setProfileLoading(true);
                const supabase = await createSPASassClient();
                const { data, error: profileError } = await supabase.getProfile(user.id);
                
                if (profileError) {
                    console.error('Error loading profile:', profileError);
                    return;
                }
                
                if (data) {
                    setFirstname(data.fistname || '');
                    setLastname(data.lastname || '');
                }
            } catch (err) {
                console.error('Error loading profile:', err);
            } finally {
                setProfileLoading(false);
            }
        }
        
        loadProfile();
    }, [user?.id]);

    const handleProfileUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user?.id) {
            setError(t('mfa.errors.userNotFound'));
            return;
        }

        setProfileSaving(true);
        setError('');
        setSuccess('');

        try {
            const supabase = await createSPASassClient();
            const { data, error: updateError } = await supabase.updateProfile(user.id, {
                fistname: firstname.trim() || null,
                lastname: lastname.trim() || null,
            });

            if (updateError) throw updateError;

            if (data) {
                setSuccess(t('mfa.profileUpdatedSuccessfully'));
                setTimeout(() => setSuccess(''), 5000);
            }
        } catch (err: Error | unknown) {
            if (err instanceof Error) {
                console.error('Error updating profile:', err);
                setError(err.message);
            } else {
                console.error('Error updating profile:', err);
                setError(t('mfa.errors.failedToUpdateProfile'));
            }
        } finally {
            setProfileSaving(false);
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) {
            setError(t('mfa.errors.newPasswordsDontMatch'));
            return;
        }

        setLoading(true);
        setError('');
        setSuccess('');

        try {
            const supabase = await createSPASassClient();
            const client = supabase.getSupabaseClient();

            const { error } = await client.auth.updateUser({
                password: newPassword
            });

            if (error) throw error;

            setSuccess(t('mfa.passwordUpdatedSuccessfully'));
            setNewPassword('');
            setConfirmPassword('');
        } catch (err: Error | unknown) {
            if (err instanceof Error) {
                console.error('Error updating password:', err);
                setError(err.message);
            } else {
                console.error('Error updating password:', err);
                setError(t('mfa.errors.failedToUpdatePassword'));
            }
        } finally {
            setLoading(false);
        }
    };



    return (
        <div className="space-y-6 p-6">
            <div className="space-y-2">
                <h1 className="text-3xl font-bold tracking-tight">{t('mfa.settings')}</h1>
                <p className="text-muted-foreground">
                    {t('mfa.manageSettingsAndPreferences')}
                </p>
            </div>

            {error && (
                <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                </Alert>
            )}

            {success && (
                <Alert>
                    <CheckCircle className="h-4 w-4" />
                    <AlertDescription>{success}</AlertDescription>
                </Alert>
            )}

            <div className="grid gap-6">
                <div className="lg:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <User className="h-5 w-5" />
                                {t('mfa.userDetails')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {profileLoading ? (
                                <div className="text-sm text-muted-foreground">{t('mfa.loading')}</div>
                            ) : (
                                <form onSubmit={handleProfileUpdate} className="space-y-4">
                                    <div>
                                        <label htmlFor="firstname" className="block text-sm font-medium text-gray-700 mb-1">
                                            {t('mfa.firstName')}
                                        </label>
                                        <Input
                                            type="text"
                                            id="firstname"
                                            value={firstname}
                                            onChange={(e) => setFirstname(e.target.value)}
                                            placeholder={t('mfa.enterFirstName')}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="lastname" className="block text-sm font-medium text-gray-700 mb-1">
                                            {t('mfa.lastName')}
                                        </label>
                                        <Input
                                            type="text"
                                            id="lastname"
                                            value={lastname}
                                            onChange={(e) => setLastname(e.target.value)}
                                            placeholder={t('mfa.enterLastName')}
                                            className="w-full"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-500">{t('mfa.email')}</label>
                                        <p className="mt-1 text-sm text-gray-700">{user?.email}</p>
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-500">{t('mfa.userId')}</label>
                                        <p className="mt-1 text-sm text-gray-700 font-mono text-xs">{user?.id}</p>
                                    </div>
                                    <Button
                                        type="submit"
                                        disabled={profileSaving}
                                        className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
                                    >
                                        {profileSaving ? t('mfa.saving') : t('mfa.saveChanges')}
                                    </Button>
                                </form>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Key className="h-5 w-5" />
                                {t('mfa.changePassword')}
                            </CardTitle>
                            <CardDescription>{t('mfa.updatePasswordDescription')}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handlePasswordChange} className="space-y-4">
                                <div>
                                    <label htmlFor="new-password" className="block text-sm font-medium text-gray-700">
                                        {t('mfa.newPassword')}
                                    </label>
                                    <input
                                        type="password"
                                        id="new-password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500 text-sm"
                                        required
                                    />
                                    <PasswordStrengthIndicator password={newPassword} />
                                </div>
                                <div>
                                    <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700">
                                        {t('mfa.confirmNewPassword')}
                                    </label>
                                    <input
                                        type="password"
                                        id="confirm-password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-primary-500 text-sm"
                                        required
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
                                >
                                    {loading ? t('mfa.updating') : t('mfa.saveChanges')}
                                </button>
                            </form>
                        </CardContent>
                    </Card>

                    <MFASetup />
                </div>
            </div>
        </div>
    );
}