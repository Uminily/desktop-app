import { describe, expect, it } from 'vitest';
import path from 'node:path';
import {
  getBrowserUserDataDirCandidates,
  getChromeUserDataDirCandidates,
  resolveBrowserProfilePath,
  resolveChromeProfilePath,
} from '../../../src/main/chrome-import/profiles';
import { chromeBinaryCandidates } from '../../../src/main/chrome-import/cookies';
import { getBrowserDescriptor, type BrowserId } from '../../../src/main/chrome-import/browsers';

describe('chrome import path helpers (Chrome legacy)', () => {
  it('uses LOCALAPPDATA for Windows Chrome profile discovery', () => {
    const candidates = getChromeUserDataDirCandidates({
      platform: 'win32',
      homedir: 'C:\\Users\\Ada',
      env: { LOCALAPPDATA: 'C:\\Users\\Ada\\AppData\\Local' },
    });

    expect(candidates[0]).toBe('C:\\Users\\Ada\\AppData\\Local\\Google\\Chrome\\User Data');
  });

  it('uses XDG_CONFIG_HOME for Linux Chrome profile discovery', () => {
    const candidates = getChromeUserDataDirCandidates({
      platform: 'linux',
      homedir: '/home/ada',
      env: { XDG_CONFIG_HOME: '/home/ada/.config' },
    });

    expect(candidates[0]).toBe(path.join('/home/ada/.config', 'google-chrome'));
  });

  it('rejects profile traversal before importing cookies', () => {
    expect(() => resolveChromeProfilePath('..', {
      platform: 'linux',
      homedir: '/home/ada',
      env: { XDG_CONFIG_HOME: '/home/ada/.config' },
    })).toThrow('Invalid browser profile directory');
  });

  it('includes Windows Chrome executable locations', () => {
    const candidates = chromeBinaryCandidates({
      platform: 'win32',
      homedir: 'C:\\Users\\Ada',
      env: {
        LOCALAPPDATA: 'C:\\Users\\Ada\\AppData\\Local',
        ProgramFiles: 'C:\\Program Files',
        'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      },
    });

    expect(candidates).toContain('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
    expect(candidates).toContain('C:\\Users\\Ada\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe');
  });
});

describe('multi-browser support', () => {
  it('resolves Comet User Data dir on macOS', () => {
    const candidates = getBrowserUserDataDirCandidates('comet', {
      platform: 'darwin',
      homedir: '/Users/ada',
    });
    expect(candidates).toContain('/Users/ada/Library/Application Support/Comet');
  });

  it('resolves the Comet binary path on macOS', () => {
    const binaries = getBrowserDescriptor('comet').binaryCandidates({
      platform: 'darwin',
      homedir: '/Users/ada',
    });
    expect(binaries).toContain('/Applications/Comet.app/Contents/MacOS/Comet');
  });

  it('resolves Brave User Data dir on macOS', () => {
    const candidates = getBrowserUserDataDirCandidates('brave', {
      platform: 'darwin',
      homedir: '/Users/ada',
    });
    expect(candidates).toContain('/Users/ada/Library/Application Support/BraveSoftware/Brave-Browser');
  });

  it('resolves Brave binary path on macOS', () => {
    const binaries = getBrowserDescriptor('brave').binaryCandidates({
      platform: 'darwin',
      homedir: '/Users/ada',
    });
    expect(binaries).toContain('/Applications/Brave Browser.app/Contents/MacOS/Brave Browser');
  });

  it('resolves Brave User Data dir on Windows under LOCALAPPDATA', () => {
    const candidates = getBrowserUserDataDirCandidates('brave', {
      platform: 'win32',
      homedir: 'C:\\Users\\Ada',
      env: { LOCALAPPDATA: 'C:\\Users\\Ada\\AppData\\Local' },
    });
    expect(candidates).toContain('C:\\Users\\Ada\\AppData\\Local\\BraveSoftware\\Brave-Browser\\User Data');
  });

  it('resolves Brave User Data dir on Linux', () => {
    const candidates = getBrowserUserDataDirCandidates('brave', {
      platform: 'linux',
      homedir: '/home/ada',
      env: { XDG_CONFIG_HOME: '/home/ada/.config' },
    });
    expect(candidates).toContain(path.join('/home/ada/.config', 'BraveSoftware', 'Brave-Browser'));
  });

  it('rejects traversal in browser-aware profile resolver', () => {
    expect(() => resolveBrowserProfilePath('comet', '..', {
      platform: 'darwin',
      homedir: '/Users/ada',
    })).toThrow('Invalid browser profile directory');
  });

  it('rejects unknown browser ids', () => {
    expect(() => getBrowserDescriptor('definitely-not-a-browser' as BrowserId)).toThrow(/Unknown browser id/);
  });
});
