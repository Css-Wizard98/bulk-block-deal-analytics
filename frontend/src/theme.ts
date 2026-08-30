import { theme, type ThemeConfig } from 'antd';

/**
 * Dark-mode-only theme per PRD §3 NG7 ("Light mode... deferred") / §9
 * ("dark-mode-only"). No light/dark toggle is built — this is the only
 * theme the app has in v1.
 */
export const antdThemeConfig: ThemeConfig = {
  algorithm: theme.darkAlgorithm,
  token: {
    colorPrimary: '#3b82f6',
  },
};

// Buy/sell semantic colors, shared between the deals table's side Tag and
// the timeline chart's scatter series so they stay visually consistent.
export const SIDE_COLOR = {
  buy: '#22c55e',
  sell: '#ef4444',
} as const;
