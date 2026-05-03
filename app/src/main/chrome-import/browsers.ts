import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mainLogger } from '../logger';

export type BrowserId =
  | 'chrome'
  | 'chrome-canary'
  | 'chromium'
  | 'comet'
  | 'brave'
  | 'vivaldi';

export interface BrowserDescriptor {
  id: BrowserId;
  displayName: string;
  /** Bundle/app names used to derive an icon at runtime via app.getFileIcon(). */
  iconCandidates: {
    darwin: string[];
    win32: string[];
    linux: string[];
  };
  userDataCandidates: (opts: PathOpts) => string[];
  binaryCandidates: (opts: PathOpts) => string[];
  /** Names to look for via PATH lookup as a final binary fallback. */
  pathBinaryNames: string[];
}

type Platform = NodeJS.Platform;

export interface PathOpts {
  platform?: Platform;
  env?: NodeJS.ProcessEnv;
  homedir?: string;
}

interface ResolvedOpts {
  platform: Platform;
  env: NodeJS.ProcessEnv;
  home: string;
  pathMod: typeof path;
}

function resolveOpts(opts: PathOpts): ResolvedOpts {
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const home = opts.homedir ?? os.homedir();
  const pathMod = platform === 'win32' ? path.win32 : path;
  return { platform, env, home, pathMod };
}

function macAppSupport(home: string, ...parts: string[]): string {
  return path.join(home, 'Library', 'Application Support', ...parts);
}

function winLocalAppData(env: NodeJS.ProcessEnv, home: string): string {
  return env.LOCALAPPDATA ?? path.win32.join(home, 'AppData', 'Local');
}

function linuxConfig(env: NodeJS.ProcessEnv, home: string): string {
  return env.XDG_CONFIG_HOME ?? path.join(home, '.config');
}

const CHROME: BrowserDescriptor = {
  id: 'chrome',
  displayName: 'Google Chrome',
  iconCandidates: {
    darwin: ['/Applications/Google Chrome.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'Google', 'Chrome')];
    if (platform === 'win32') return [pathMod.join(winLocalAppData(env, home), 'Google', 'Chrome', 'User Data')];
    return [pathMod.join(linuxConfig(env, home), 'google-chrome')];
  },
  binaryCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      const pf = env.ProgramFiles ?? 'C:\\Program Files';
      const pf86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
      return [
        pathMod.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        pathMod.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        pathMod.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      ];
    }
    return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable'];
  },
  pathBinaryNames: ['google-chrome', 'google-chrome-stable'],
};

const CHROME_CANARY: BrowserDescriptor = {
  id: 'chrome-canary',
  displayName: 'Chrome Canary',
  iconCandidates: {
    darwin: ['/Applications/Google Chrome Canary.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'Google', 'Chrome Canary')];
    if (platform === 'win32') return [pathMod.join(winLocalAppData(env, home), 'Google', 'Chrome SxS', 'User Data')];
    return [pathMod.join(linuxConfig(env, home), 'google-chrome-unstable')];
  },
  binaryCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [pathMod.join(local, 'Google', 'Chrome SxS', 'Application', 'chrome.exe')];
    }
    return ['/usr/bin/google-chrome-unstable'];
  },
  pathBinaryNames: ['google-chrome-unstable'],
};

const CHROMIUM: BrowserDescriptor = {
  id: 'chromium',
  displayName: 'Chromium',
  iconCandidates: {
    darwin: ['/Applications/Chromium.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'Chromium')];
    if (platform === 'win32') return [pathMod.join(winLocalAppData(env, home), 'Chromium', 'User Data')];
    return [pathMod.join(linuxConfig(env, home), 'chromium')];
  },
  binaryCandidates: (opts) => {
    const { platform, env, pathMod, home } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Chromium.app/Contents/MacOS/Chromium'];
    if (platform === 'win32') {
      const pf = env.ProgramFiles ?? 'C:\\Program Files';
      const local = winLocalAppData(env, home);
      return [
        pathMod.join(pf, 'Chromium', 'Application', 'chrome.exe'),
        pathMod.join(local, 'Chromium', 'Application', 'chrome.exe'),
      ];
    }
    return ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  },
  pathBinaryNames: ['chromium', 'chromium-browser'],
};

const COMET: BrowserDescriptor = {
  id: 'comet',
  displayName: 'Comet',
  iconCandidates: {
    darwin: ['/Applications/Comet.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'Comet')];
    // Comet ships as a Chromium fork; on Windows/Linux the User Data dir
    // hasn't been verified across versions yet — these are best-effort guesses
    // and may need adjusting.
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [
        pathMod.join(local, 'Perplexity', 'Comet', 'User Data'),
        pathMod.join(local, 'Comet', 'User Data'),
      ];
    }
    return [
      pathMod.join(linuxConfig(env, home), 'Comet'),
      pathMod.join(linuxConfig(env, home), 'comet'),
    ];
  },
  binaryCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Comet.app/Contents/MacOS/Comet'];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [
        pathMod.join(local, 'Perplexity', 'Comet', 'Application', 'Comet.exe'),
        pathMod.join(local, 'Comet', 'Application', 'Comet.exe'),
      ];
    }
    return ['/usr/bin/comet', '/opt/Comet/comet', '/opt/comet/comet'];
  },
  pathBinaryNames: ['comet', 'Comet'],
};

const BRAVE: BrowserDescriptor = {
  id: 'brave',
  displayName: 'Brave',
  iconCandidates: {
    darwin: ['/Applications/Brave Browser.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'BraveSoftware', 'Brave-Browser')];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [pathMod.join(local, 'BraveSoftware', 'Brave-Browser', 'User Data')];
    }
    return [pathMod.join(linuxConfig(env, home), 'BraveSoftware', 'Brave-Browser')];
  },
  binaryCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      const pf = env.ProgramFiles ?? 'C:\\Program Files';
      const pf86 = env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)';
      return [
        pathMod.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        pathMod.join(pf86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        pathMod.join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      ];
    }
    return ['/usr/bin/brave-browser', '/usr/bin/brave', '/opt/brave.com/brave/brave-browser'];
  },
  pathBinaryNames: ['brave-browser', 'brave'],
};

const VIVALDI: BrowserDescriptor = {
  id: 'vivaldi',
  displayName: 'Vivaldi',
  iconCandidates: {
    darwin: ['/Applications/Vivaldi.app'],
    win32: [],
    linux: [],
  },
  userDataCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return [macAppSupport(home, 'Vivaldi')];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [pathMod.join(local, 'Vivaldi', 'User Data')];
    }
    return [pathMod.join(linuxConfig(env, home), 'vivaldi')];
  },
  binaryCandidates: (opts) => {
    const { platform, env, home, pathMod } = resolveOpts(opts);
    if (platform === 'darwin') return ['/Applications/Vivaldi.app/Contents/MacOS/Vivaldi'];
    if (platform === 'win32') {
      const local = winLocalAppData(env, home);
      return [pathMod.join(local, 'Vivaldi', 'Application', 'vivaldi.exe')];
    }
    return ['/usr/bin/vivaldi', '/opt/vivaldi/vivaldi'];
  },
  pathBinaryNames: ['vivaldi', 'vivaldi-stable'],
};

export const BROWSER_CATALOG: readonly BrowserDescriptor[] = [
  CHROME,
  CHROME_CANARY,
  CHROMIUM,
  COMET,
  BRAVE,
  VIVALDI,
];

export function getBrowserDescriptor(id: BrowserId): BrowserDescriptor {
  const desc = BROWSER_CATALOG.find((b) => b.id === id);
  if (!desc) throw new Error(`Unknown browser id: ${id}`);
  return desc;
}

/** Returns the first User Data candidate that contains a `Local State` file,
 *  or null if none of the candidates exist on disk. Cheap stat-only check. */
export function resolveBrowserUserDataDir(id: BrowserId, opts: PathOpts = {}): string | null {
  const desc = getBrowserDescriptor(id);
  const { pathMod } = resolveOpts(opts);
  for (const candidate of desc.userDataCandidates(opts)) {
    if (fs.existsSync(pathMod.join(candidate, 'Local State'))) return candidate;
  }
  return null;
}

/** Walks the catalog and returns descriptors for every browser whose User
 *  Data dir has a `Local State` (i.e. is actually used) AND whose binary is
 *  present somewhere we can find it. We require both because cookie import
 *  needs to launch the browser headlessly — a User Data dir without a binary
 *  can't be re-driven. */
export function getInstalledBrowsers(opts: PathOpts = {}): BrowserDescriptor[] {
  const installed: BrowserDescriptor[] = [];
  for (const desc of BROWSER_CATALOG) {
    const userData = resolveBrowserUserDataDir(desc.id, opts);
    if (!userData) continue;
    const binary = findBrowserBinary(desc.id, opts);
    if (!binary) {
      mainLogger.debug('browsers.detect.binaryMissing', { id: desc.id, userData });
      continue;
    }
    installed.push(desc);
  }
  mainLogger.info('browsers.detect.ok', {
    installed: installed.map((b) => b.id),
  });
  return installed;
}

function findOnPath(names: string[], env: NodeJS.ProcessEnv, platform: Platform): string | null {
  const pathValue = platform === 'win32' ? env.Path ?? env.PATH ?? '' : env.PATH ?? '';
  const delimiter = platform === 'win32' ? ';' : ':';
  const pathMod = platform === 'win32' ? path.win32 : path;
  for (const dir of pathValue.split(delimiter).filter(Boolean)) {
    for (const name of names) {
      const candidate = pathMod.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export function findBrowserBinary(id: BrowserId, opts: PathOpts = {}): string | null {
  const desc = getBrowserDescriptor(id);
  for (const p of desc.binaryCandidates(opts)) {
    if (fs.existsSync(p)) return p;
  }
  const { platform, env } = resolveOpts(opts);
  const names = [...desc.pathBinaryNames];
  if (platform === 'win32') {
    // PATH on Windows often omits the .exe suffix in script invocations.
    for (const n of desc.pathBinaryNames) {
      if (!n.toLowerCase().endsWith('.exe')) names.push(`${n}.exe`);
    }
  }
  return findOnPath(names, env, platform);
}
