import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { profileService } from '../services/profile.service.js';
import {
  DEFAULT_TIMEZONE,
  normalizeTimezone,
} from '../../../shared/constants/timezones.js';
import { toast } from '../../../shared/utils/toast.js';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

/**
 * Feature Hook: useProfile
 * Layer: features/profile/hooks/
 * Responsibility: Manages profile form state, dirty tracking, deferred image uploads, validation,
 * communicates with the real backend API, and synchronizes with Redux.
 */
export function useProfile() {
  const { user, updateProfile } = useAuth();

  const mapUserToProfile = (u) => ({
    avatar: u?.avatar || '',
    fullName: u?.name || '',
    username: u?.username || (u?.email ? u.email.split('@')[0] : ''),
    email: u?.email || '',
    phoneNumber: u?.phone || '',
    department: u?.department || '',
    responsibility: u?.responsibility || '',
    jobTitle: u?.jobTitle || '',
    jobDescription: u?.jobDescription || '',
    bio: u?.bio || '',
    location: u?.location || 'Remote',
    timeZone: normalizeTimezone(u?.timezone) || DEFAULT_TIMEZONE,
    emailVerified: u?.isEmailVerified !== undefined ? Boolean(u.isEmailVerified) : false,
    twoFactorEnabled: Boolean(u?.twoFactorEnabled),
  });

  const [savedData, setSavedData] = useState(() => mapUserToProfile(user));
  const [formData, setFormData] = useState(() => mapUserToProfile(user));
  const [pendingAvatarFile, setPendingAvatarFile] = useState(null);
  const [isAvatarRemoved, setIsAvatarRemoved] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [serverError, setServerError] = useState(null);

  const previewUrlRef = useRef(null);

  // Clean up any lingering object URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  /**
   * Deterministic shallow comparison of tracked primitive profile fields
   */
  const isProfileFormModified = (current, saved) => {
    if (!current || !saved) return false;
    const trackedKeys = [
      'fullName',
      'username',
      'phoneNumber',
      'department',
      'responsibility',
      'jobTitle',
      'jobDescription',
      'bio',
      'location',
      'timeZone',
      'twoFactorEnabled',
    ];
    return trackedKeys.some(
      (k) => (current[k] ?? '') !== (saved[k] ?? '')
    );
  };

  // Check if form has unsaved modifications
  const isDirty = useMemo(() => {
    const isFormModified = isProfileFormModified(formData, savedData);
    const hasPendingFile = Boolean(pendingAvatarFile);
    const hasAvatarRemoval = isAvatarRemoved && Boolean(savedData.avatar);
    return isFormModified || hasPendingFile || hasAvatarRemoval;
  }, [formData, savedData, pendingAvatarFile, isAvatarRemoved]);

  const isDirtyRef = useRef(false);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  // Sync profile data from server on mount
  useEffect(() => {
    let isMounted = true;
    const loadProfile = async () => {
      try {
        setIsLoading(true);
        const res = await profileService.getProfile();
        const freshUser = res?.user;
        if (freshUser && isMounted) {
          updateProfile(freshUser);
          const mapped = mapUserToProfile(freshUser);
          setFormData(mapped);
          setSavedData(mapped);
        }
      } catch (err) {
        console.warn('Could not refresh profile from server:', err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [updateProfile]);

  // Sync when user prop in Redux changes if form is not dirty
  useEffect(() => {
    if (user && !isDirtyRef.current) {
      const mapped = mapUserToProfile(user);
      setFormData(mapped);
      setSavedData(mapped);
    }
  }, [user]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
    if (serverError) {
      setServerError(null);
    }
  };

  /**
   * Only updates the local preview when a file is selected.
   * NO API call is dispatched here. API is called only on Save Changes.
   */
  const handlePhotoSelect = (file) => {
    if (!file) return;

    // Client-side validation: file type
    if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase())) {
      const msg = 'Unsupported file format. Please upload a JPEG, PNG, or WebP image.';
      setServerError(msg);
      toast.failed(msg);
      return;
    }

    // Client-side validation: file size (max 5MB)
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      const msg = 'File size limit exceeded. Maximum allowed size is 5MB.';
      setServerError(msg);
      toast.failed(msg);
      return;
    }

    setServerError(null);

    // Revoke previous preview URL if any
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    // Create local preview URL without triggering any API request
    const previewUrl = URL.createObjectURL(file);
    previewUrlRef.current = previewUrl;

    // Update pending file and preview
    setPendingAvatarFile(file);
    setIsAvatarRemoved(false);
    setFormData((prev) => ({ ...prev, avatar: previewUrl }));
  };

  /**
   * Only updates local state when avatar is removed.
   * NO API call is dispatched here. API is called only on Save Changes.
   */
  const handlePhotoRemove = () => {
    setServerError(null);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingAvatarFile(null);
    setIsAvatarRemoved(true);
    setFormData((prev) => ({ ...prev, avatar: '' }));
  };

  const validate = () => {
    const errs = {};
    if (!formData.fullName?.trim()) {
      errs.fullName = 'Full name is required';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  /**
   * Dispatches upload API and updates profile when user clicks Save Changes.
   */
  const saveChanges = async () => {
    if (!validate()) {
      toast.warning('Please fill in all required profile fields.');
      return false;
    }

    setIsSaving(true);
    setServerError(null);
    const toastId = toast.pending('Saving profile changes...');

    try {
      let finalAvatarUrl = formData.avatar;

      // 1. If an image file was selected, upload it to the server now
      if (pendingAvatarFile) {
        const uploadRes = await profileService.uploadAvatar(pendingAvatarFile);
        finalAvatarUrl = uploadRes?.data?.url || uploadRes?.user?.avatar || finalAvatarUrl;

        // Clean up preview URL
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
          previewUrlRef.current = null;
        }
      } else if (isAvatarRemoved && savedData.avatar) {
        // 2. If avatar was marked for removal, call delete avatar endpoint now
        await profileService.deleteAvatar();
        finalAvatarUrl = '';
      }

      // 3. Update the rest of the profile
      const payload = {
        name: formData.fullName.trim(),
        username: formData.username.trim(),
        avatar: finalAvatarUrl,
        department: (formData.department || '').trim(),
        responsibility: (formData.responsibility || '').trim(),
        jobTitle: formData.jobTitle.trim(),
        jobDescription: (formData.jobDescription || '').trim(),
        bio: formData.bio.trim(),
        phone: formData.phoneNumber.trim(),
        location: formData.location.trim(),
        timezone: normalizeTimezone(formData.timeZone) || DEFAULT_TIMEZONE,
        twoFactorEnabled: formData.twoFactorEnabled,
      };

      const response = await profileService.updateProfile(payload);
      const updatedUser = response?.user || { ...payload, avatar: finalAvatarUrl };

      // Sync with Redux Auth State & localStorage
      updateProfile(updatedUser);

      const syncedProfile = {
        ...formData,
        avatar: finalAvatarUrl,
      };

      setFormData(syncedProfile);
      setSavedData(syncedProfile);
      setPendingAvatarFile(null);
      setIsAvatarRemoved(false);
      setIsSaving(false);
      setSaveSuccess(true);
      if (toastId) {
        toast.update(toastId, {
          variant: 'success',
          message: 'Your profile information has been successfully updated.',
        });
      } else {
        toast.success('Your profile information has been successfully updated.');
      }
      setTimeout(() => setSaveSuccess(false), 3500);
      return true;
    } catch (err) {
      const errMsg = err.message || 'Failed to update profile. Please try again.';
      setIsSaving(false);
      setServerError(errMsg);
      if (toastId) {
        toast.update(toastId, {
          variant: 'failed',
          message: errMsg,
        });
      } else {
        toast.failed(errMsg);
      }
      return false;
    }
  };

  const cancelChanges = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingAvatarFile(null);
    setIsAvatarRemoved(false);
    setFormData(savedData);
    setErrors({});
    setServerError(null);
  };

  const toggle2FA = () => {
    handleChange('twoFactorEnabled', !formData.twoFactorEnabled);
  };

  return {
    formData,
    savedData,
    pendingAvatarFile,
    isAvatarRemoved,
    errors,
    serverError,
    isDirty,
    isSaving,
    isLoading,
    saveSuccess,
    handleChange,
    handlePhotoSelect,
    handlePhotoUpload: handlePhotoSelect, // backward compatibility
    handlePhotoRemove,
    saveChanges,
    cancelChanges,
    toggle2FA,
  };
}

export default useProfile;
