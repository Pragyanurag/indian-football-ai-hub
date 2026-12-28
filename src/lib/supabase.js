import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://tzfqejwymvqzevuwzxrk.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_OJZaP_LYofToSU_Fkhjjiw_M13zWMm7';

export const supabase =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

const DEVICE_ID_KEY = 'ifah_anon_device_id';

export function getAnonymousDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? `fan_${crypto.randomUUID()}`
          : `fan_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return `fan_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function formatKickoffIST(isoString) {
  try {
    const dt = new Date(isoString);
    const date = dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const time = dt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return { date, time: `${time.toUpperCase()} IST` };
  } catch {
    return { date: 'TBC', time: 'TBC IST' };
  }
}

export function formatSyncTimestampIST(isoString) {
  if (!isoString) return null;
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return null;
    const formatted = dt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${formatted.toUpperCase()} IST`;
  } catch {
    return null;
  }
}
