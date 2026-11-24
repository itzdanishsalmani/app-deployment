import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

// EDIT: your deployed site.
export const VERSION_URL = 'https://your-project.vercel.app/version.json';

export type VersionInfo = {
  latestVersionCode: number;
  latestVersionName: string;
  apkUrl: string;
  websiteUrl?: string;
  changelog: string;
  forceUpdate: boolean;
};

/** Installed versionCode (Android `versionCode` from android/app/build.gradle). */
export function getInstalledVersionCode(): number {
  const n = parseInt(DeviceInfo.getBuildNumber(), 10);
  return Number.isFinite(n) ? n : 0;
}

export function getInstalledVersionName(): string {
  return DeviceInfo.getVersion();
}

function isHttps(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\//i.test(url);
}

function parse(json: any): VersionInfo | null {
  if (!json || typeof json !== 'object') return null;
  const code = Number(json.latestVersionCode);
  if (!Number.isInteger(code) || !isHttps(json.apkUrl)) return null;
  return {
    latestVersionCode: code,
    latestVersionName: String(json.latestVersionName ?? code),
    apkUrl: json.apkUrl,
    websiteUrl: isHttps(json.websiteUrl) ? json.websiteUrl : undefined,
    changelog: typeof json.changelog === 'string' ? json.changelog : '',
    forceUpdate: json.forceUpdate === true,
  };
}

/** Fetches version.json. Returns null on any network or format error, so it never crashes the app. */
export async function fetchVersionInfo(url = VERSION_URL, timeoutMs = 8000): Promise<VersionInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, {
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache', Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return parse(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Returns update info if the server has a newer versionCode than the installed app, otherwise null. */
export async function checkForUpdate(url = VERSION_URL): Promise<VersionInfo | null> {
  if (Platform.OS !== 'android') return null;
  const info = await fetchVersionInfo(url);
  if (!info) return null;
  return info.latestVersionCode > getInstalledVersionCode() ? info : null;
}
