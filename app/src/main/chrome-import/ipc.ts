import { ipcMain } from 'electron';
import { mainLogger } from '../logger';
import { detectBrowserProfiles, detectChromeProfiles } from './profiles';
import { importBrowserProfileCookies, listSessionCookies } from './cookies';
import { type BrowserId, getInstalledBrowsers } from './browsers';
import type { AccountStore } from '../identity/AccountStore';

export interface ChromeImportHandlerDeps {
  accountStore: AccountStore;
}

interface InstalledBrowser {
  id: BrowserId;
  displayName: string;
}

function knownBrowserId(value: unknown): BrowserId {
  if (typeof value !== 'string') return 'chrome';
  // Whitelist — never trust the renderer for the dispatch key.
  const known: BrowserId[] = ['chrome', 'chrome-canary', 'chromium', 'comet', 'brave', 'vivaldi'];
  return (known as string[]).includes(value) ? (value as BrowserId) : 'chrome';
}

export function registerChromeImportHandlers(deps: ChromeImportHandlerDeps): void {
  const { accountStore } = deps;
  mainLogger.info('chromeImportHandlers.register');

  ipcMain.handle('chrome-import:detect-browsers', (): InstalledBrowser[] => {
    const installed = getInstalledBrowsers().map((b) => ({ id: b.id, displayName: b.displayName }));
    mainLogger.info('chromeImportHandlers.detectBrowsers', { count: installed.length, ids: installed.map((b) => b.id) });
    return installed;
  });

  ipcMain.handle('chrome-import:detect-profiles', (_event, rawBrowserId?: string) => {
    const browserId = rawBrowserId ? knownBrowserId(rawBrowserId) : 'chrome';
    mainLogger.info('chromeImportHandlers.detectProfiles', { browserId });
    // When called with no argument we keep the legacy Chrome-only behaviour
    // so older preload bindings continue to work during a partial reload.
    return rawBrowserId ? detectBrowserProfiles(browserId) : detectChromeProfiles();
  });

  ipcMain.handle(
    'chrome-import:import-cookies',
    async (_event, profileDirOrPayload: string | { browserId: string; profileDir: string }, maybeProfileDir?: string) => {
      // Two call shapes for back-compat:
      //   importCookies(profileDir)                              ← legacy, Chrome-only
      //   importCookies({ browserId, profileDir })               ← new
      //   importCookies(browserId, profileDir)                   ← also new, positional
      let browserId: BrowserId = 'chrome';
      let profileDir: string;
      if (typeof profileDirOrPayload === 'string' && typeof maybeProfileDir === 'string') {
        browserId = knownBrowserId(profileDirOrPayload);
        profileDir = maybeProfileDir;
      } else if (typeof profileDirOrPayload === 'object' && profileDirOrPayload !== null) {
        browserId = knownBrowserId(profileDirOrPayload.browserId);
        profileDir = profileDirOrPayload.profileDir;
      } else {
        profileDir = profileDirOrPayload as string;
      }

      mainLogger.info('chromeImportHandlers.importCookies', { browserId, profileDir });
      const result = await importBrowserProfileCookies(browserId, profileDir);
      // Persist a sync record so the UI can show "Synced 5m ago" on the next
      // open. Keyed by `${browserId}:${profileDir}` so e.g. Comet/Default and
      // Chrome/Default don't clobber each other's history.
      accountStore.recordChromeProfileSync(`${browserId}:${profileDir}`, {
        imported: result.imported,
        total: result.total,
        domain_count: result.domains.length,
        new_cookies: result.newCookies,
        updated_cookies: result.updatedCookies,
        unchanged_cookies: result.unchangedCookies,
        new_domain_count: result.newDomains.length,
        updated_domain_count: result.updatedDomains.length,
      });
      return result;
    },
  );

  ipcMain.handle('chrome-import:list-cookies', async () => {
    const cookies = await listSessionCookies();
    mainLogger.info('chromeImportHandlers.listCookies', { count: cookies.length });
    return cookies;
  });

  ipcMain.handle('chrome-import:get-syncs', () => {
    return accountStore.getChromeProfileSyncs();
  });

  mainLogger.info('chromeImportHandlers.register.done');
}

export function unregisterChromeImportHandlers(): void {
  ipcMain.removeHandler('chrome-import:detect-browsers');
  ipcMain.removeHandler('chrome-import:detect-profiles');
  ipcMain.removeHandler('chrome-import:import-cookies');
  ipcMain.removeHandler('chrome-import:list-cookies');
  ipcMain.removeHandler('chrome-import:get-syncs');
  mainLogger.info('chromeImportHandlers.unregistered');
}
