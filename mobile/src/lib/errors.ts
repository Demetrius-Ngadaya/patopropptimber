import { Platform } from 'react-native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { runtime } from './runtime';

/**
 * Errors in the app, sent to the Software Engineer's error log (POST errors/report):
 * crashes and screens that failed, with the screen and the last few screens opened.
 * Being offline is normal for the till, so "no internet" is never reported.
 * Never throws.
 */

const MAX_CRUMBS = 15;
const MAX_REPORTS = 10;
const PAUSE_MS = 30_000;

let screen = '';
const crumbs: string[] = [];
const recent = new Map<string, number>();
let sent = 0;
let installed = false;

export const appVersion = (): string => `${Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0'} (${Application.nativeBuildVersion ?? '—'})`;

/** The screen being shown, sent with API calls (X-Page) so server errors say where they happened. */
export function noteScreen(path: string) {
  if (!path || path === screen) return;
  screen = path;
  crumbs.push(`Opened ${path}`.slice(0, 200));
  if (crumbs.length > MAX_CRUMBS) crumbs.shift();
}

export const currentScreen = () => screen;

export type AppErrorReport = { kind: 'crash' | 'request' | 'promise'; name?: string; message: string; stack?: string; method?: string; path?: string; status?: number };

export function reportError(report: AppErrorReport) {
  const { apiUrl, token } = runtime.get();
  if (!apiUrl || !report.message || sent >= MAX_REPORTS) return;
  const key = `${report.kind}|${report.name}|${report.message}|${report.path ?? ''}`;
  const last = recent.get(key);
  if (last && Date.now() - last < PAUSE_MS) return;
  recent.set(key, Date.now());
  sent++;

  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'PatoProMobile' };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    void fetch(`${apiUrl.replace(/\/+$/, '')}/api/v1/errors/report`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...report,
        message: report.message.slice(0, 2000),
        name: report.name?.slice(0, 190),
        stack: report.stack?.slice(0, 15000),
        page: screen || undefined,
        breadcrumbs: [...crumbs],
        app_version: appVersion().slice(0, 40),
        platform: 'mobile',
        device: { os: `${Platform.OS} ${String(Platform.Version)}`.slice(0, 120), model: (Constants.deviceName ?? '').slice(0, 120) },
      }),
    }).catch(() => undefined);
  } catch {
    /* never break the app */
  }
}

type GlobalHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsType = { getGlobalHandler(): GlobalHandler; setGlobalHandler(handler: GlobalHandler): void };

/** Crashes nothing else caught. The app's normal handling still runs afterwards. */
export function installErrorReporter() {
  if (installed) return;
  installed = true;
  const utils = (globalThis as unknown as { ErrorUtils?: ErrorUtilsType }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => {
    const e = error instanceof Error ? error : new Error(String(error));
    reportError({ kind: 'crash', name: isFatal ? `${e.name} (app closed)` : e.name, message: e.message, stack: e.stack });
    previous?.(error, isFatal);
  });
}
