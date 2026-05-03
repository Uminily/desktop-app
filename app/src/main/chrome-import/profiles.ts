import fs from 'node:fs';
import path from 'node:path';
import { mainLogger } from '../logger';
import {
  type BrowserId,
  type PathOpts,
  getBrowserDescriptor,
  resolveBrowserUserDataDir,
} from './browsers';

export interface ChromeProfile {
  directory: string;
  name: string;
  email: string;
  avatarIcon: string;
}

type Platform = NodeJS.Platform;

type ChromePathOptions = PathOpts;

/** @deprecated kept for back-compat with existing tests/callers. Use
 *  `getBrowserUserDataDirCandidates(browserId, opts)` to target a specific
 *  Chromium-family browser. */
export function getChromeUserDataDirCandidates(opts: ChromePathOptions = {}): string[] {
  return getBrowserUserDataDirCandidates('chrome', opts);
}

export function getBrowserUserDataDirCandidates(
  browserId: BrowserId,
  opts: ChromePathOptions = {},
): string[] {
  return getBrowserDescriptor(browserId).userDataCandidates(opts);
}

/** @deprecated — use `resolveBrowserUserDataDir(browserId, opts)`. */
export function getChromeUserDataDir(opts: ChromePathOptions = {}): string {
  const resolved = resolveBrowserUserDataDir('chrome', opts);
  if (resolved) return resolved;
  return getBrowserUserDataDirCandidates('chrome', opts)[0];
}

function hasCookieStore(userDataDir: string, profileDir: string): boolean {
  return [
    path.join(userDataDir, profileDir, 'Cookies'),
    path.join(userDataDir, profileDir, 'Network', 'Cookies'),
  ].some((cookiePath) => fs.existsSync(cookiePath));
}

/** Resolves a user-supplied profile directory name (e.g. "Default", "Profile 1")
 *  to an absolute path, refusing anything that would escape the browser's
 *  User Data dir (e.g. "..", absolute paths). */
export function resolveBrowserProfilePath(
  browserId: BrowserId,
  profileDir: string,
  opts: ChromePathOptions = {},
): string {
  const platform: Platform = opts.platform ?? process.platform;
  const pathMod = platform === 'win32' ? path.win32 : path;
  if (!profileDir || pathMod.isAbsolute(profileDir)) {
    throw new Error('Invalid browser profile directory');
  }
  const userDataDir = resolveBrowserUserDataDir(browserId, opts)
    ?? getBrowserUserDataDirCandidates(browserId, opts)[0];
  const resolved = pathMod.resolve(userDataDir, profileDir);
  const root = pathMod.resolve(userDataDir);
  if (resolved !== root && resolved.startsWith(root + pathMod.sep)) return resolved;
  throw new Error('Invalid browser profile directory');
}

/** @deprecated — use `resolveBrowserProfilePath(browserId, profileDir, opts)`. */
export function resolveChromeProfilePath(profileDir: string, opts: ChromePathOptions = {}): string {
  return resolveBrowserProfilePath('chrome', profileDir, opts);
}

export function detectBrowserProfiles(browserId: BrowserId): ChromeProfile[] {
  const userDataDir = resolveBrowserUserDataDir(browserId)
    ?? getBrowserUserDataDirCandidates(browserId)[0];
  const localStatePath = path.join(userDataDir, 'Local State');

  if (!fs.existsSync(localStatePath)) {
    mainLogger.warn('browserImport.detectProfiles.noLocalState', {
      browserId,
      path: localStatePath,
    });
    return [];
  }

  let localState: {
    profile?: {
      info_cache?: Record<string, {
        name?: string;
        gaia_name?: string;
        user_name?: string;
        avatar_icon?: string;
      }>;
    };
  };

  try {
    const raw = fs.readFileSync(localStatePath, 'utf-8');
    localState = JSON.parse(raw);
  } catch (err) {
    mainLogger.error('browserImport.detectProfiles.parseError', {
      browserId,
      error: (err as Error).message,
    });
    return [];
  }

  const infoCache = localState?.profile?.info_cache;
  if (!infoCache) {
    // Some Chromium forks (notably single-profile-by-default builds) lack
    // info_cache but still have a `Default` profile dir. Surface it so the
    // user has at least one entry to sync.
    if (hasCookieStore(userDataDir, 'Default')) {
      return [{ directory: 'Default', name: 'Default', email: '', avatarIcon: '' }];
    }
    mainLogger.warn('browserImport.detectProfiles.noInfoCache', { browserId });
    return [];
  }

  const profiles: ChromeProfile[] = [];

  for (const [dir, info] of Object.entries(infoCache)) {
    if (!hasCookieStore(userDataDir, dir)) {
      mainLogger.debug('browserImport.detectProfiles.noCookiesDb', { browserId, dir });
      continue;
    }

    profiles.push({
      directory: dir,
      name: info.gaia_name || info.name || dir,
      email: info.user_name || '',
      avatarIcon: info.avatar_icon || '',
    });
  }

  mainLogger.info('browserImport.detectProfiles.ok', {
    browserId,
    profileCount: profiles.length,
    directories: profiles.map((p) => p.directory),
  });

  return profiles;
}

/** @deprecated — defaults to Chrome. Call `detectBrowserProfiles(browserId)`. */
export function detectChromeProfiles(): ChromeProfile[] {
  return detectBrowserProfiles('chrome');
}
