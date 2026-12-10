import { useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';

const extractErrorMessage = (err) => {
  const details = err?.data?.error?.details;
  if (Array.isArray(details) && details.length > 0) {
    return details.map((d) => `${d.field ? `${d.field}: ` : ''}${d.message}`).join(' | ');
  }
  return err?.message || 'An unexpected error occurred.';
};

/**
 * Hook for fetching and updating the authenticated user's profile via /api/v1/users/profile.
 */
const useProfile = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(API.USERS.PROFILE);
      const user = res?.data?.user ?? res?.data ?? null;
      setProfile(user);
      return user;
    } catch (err) {
      const msg = extractErrorMessage(err);
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await api.put(API.USERS.PROFILE, payload);
      const updatedUser = res?.data?.user ?? res?.data ?? null;
      setProfile(updatedUser);
      return updatedUser;
    } catch (err) {
      const msg = extractErrorMessage(err);
      setSaveError(msg);
      throw new Error(msg);
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    profile,
    loading,
    saving,
    error,
    saveError,
    fetchProfile,
    updateProfile,
  };
};

export default useProfile;
