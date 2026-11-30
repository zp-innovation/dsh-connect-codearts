import React from 'react';
import { LOCALE_NS, PROVIDER, SETTINGS_SECTION_ID } from '../constants.js';
import type { CodeArtsSnapshot } from '../types.js';
import { CodeArtsCard, apiFetch } from './CodeArtsCard.js';
import { ComposerCreditsGate } from './ComposerCredits.js';
import { LOCALE_MESSAGES } from './locale.js';
import { ModelLabel } from './ModelLabel.js';
import { PluginIcon } from './PluginIcon.js';
import { openCodeArtsSettingsSection } from './settings-jump.js';

export const name = 'dsh-connect-codearts';
export const inject = ['slots', 'locale'];

const PANEL_ID = SETTINGS_SECTION_ID;

function defaultSchedule(run: () => void, ms: number): void {
  try {
    window.setTimeout(run, ms);
  } catch {
    run();
  }
}

export function apply(ctx: any): void {
  try {
    const softGet = (serviceName: string): unknown => {
      try {
        return ctx?.get?.(serviceName);
      } catch {
        return undefined;
      }
    };

    const locale = softGet('locale') ?? ctx?.locale;
    if (locale && typeof locale.register === 'function') {
      try {
        ctx.effect?.(() => locale.register(LOCALE_NS, LOCALE_MESSAGES), 'dsh-connect-codearts: settings copy');
      } catch {
        try { locale.register(LOCALE_NS, LOCALE_MESSAGES); } catch {}
      }
    }
    const t = typeof locale?.bind === 'function'
      ? locale.bind(LOCALE_NS)
      : (key: string) => (LOCALE_MESSAGES as any)?.zh?.[key] ?? key;

    const slots = (softGet('slots') ?? ctx?.slots) as any;
    if (typeof slots?.inject !== 'function' || typeof slots?.register !== 'function') {
      console.warn('[dsh-connect-codearts] settings slot API unavailable; HTTP routes remain active');
      return;
    }

    const disposers: Array<() => void> = [];
    let panelDisposers: Array<() => void> = [];
    let sidebarEnabled = false;
    let iconMono = false;
    let settingsScope: { getSnapshot(): unknown; subscribe?: (fn: () => void) => () => void } | undefined;

    const backToConversation = (): void => {
      try {
        const layout = softGet('layout') as { selectPanel?: (id: string | null) => void } | undefined;
        layout?.selectPanel?.(null);
      } catch {}
    };

    const openSettingsSection = (): boolean =>
      openCodeArtsSettingsSection({
        sectionId: SETTINGS_SECTION_ID,
        label: () => t('nav.panel'),
        get: softGet,
        onGiveUp: () => {
          const navigation = softGet('pluginNavigation') as { openBundle?: (id: string) => void } | undefined;
          if (navigation && typeof navigation.openBundle === 'function') {
            try { navigation.openBundle(SETTINGS_SECTION_ID); } catch {}
          }
        },
      });

    const syncSidebarRow = (): void => {
      for (const d of panelDisposers) {
        try { d(); } catch {}
      }
      panelDisposers = [];
      if (!sidebarEnabled) return;
      if (typeof slots?.inject !== 'function') return;

      try {
        const dSide = slots.inject('sidebar.panellist', () =>
          slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 6,
              label: () => t('nav.panel'),
            },
            (iconProps: any) => (
              <PluginIcon
                size={typeof iconProps?.size === 'number' ? iconProps.size : 16}
                mono={iconMono}
                style={{ opacity: iconProps?.active === false ? 0.78 : 1 }}
              />
            ),
          ),
        );
        if (typeof dSide === 'function') panelDisposers.push(dSide);
      } catch {}
    };

    const rebindSlots = (): void => {
      for (const d of disposers) {
        try { d(); } catch {}
      }
      disposers.length = 0;

      const dSec = slots.inject('settings.section', () => {
        const inner: Array<() => void> = [];
        inner.push(slots.register(
          {
            name: 'settings.section',
            id: SETTINGS_SECTION_ID,
            order: 37,
            locale: LOCALE_NS,
            label: () => t('nav.panel'),
            inject: () => ({
              surface: 'settings',
              onSidebarPanelChanged: (v: boolean) => {
                if (sidebarEnabled !== v) {
                  sidebarEnabled = v;
                  syncSidebarRow();
                }
              },
              onIconStyleChanged: (m: boolean) => {
                if (iconMono !== m) {
                  iconMono = m;
                  rebindSlots();
                }
              },
            }),
          },
          CodeArtsCard,
        ));
        try {
          const dIcon = slots.inject('settings.section.icon', () =>
            slots.register(
              {
                name: 'settings.section.icon',
                id: SETTINGS_SECTION_ID,
                locale: LOCALE_NS,
              },
              (iconProps: any) => (
                <PluginIcon
                  size={typeof iconProps?.size === 'number' ? iconProps.size : 16}
                  mono={iconMono}
                  style={{ opacity: iconProps?.active === false ? 0.78 : 1 }}
                />
              ),
            ),
          );
          if (typeof dIcon === 'function') inner.push(dIcon);
        } catch {}
        return () => {
          for (const d of inner) {
            try { d(); } catch {}
          }
        };
      });
      if (typeof dSec === 'function') disposers.push(dSec);

      try {
        const dMain = slots.inject('main', () =>
          slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              id: PANEL_ID,
              locale: LOCALE_NS,
              inject: () => ({
                surface: 'main',
                backToConversation,
                onSidebarPanelChanged: (v: boolean) => {
                  if (sidebarEnabled !== v) {
                    sidebarEnabled = v;
                    syncSidebarRow();
                  }
                  if (!v) backToConversation();
                },
                onIconStyleChanged: (m: boolean) => {
                  if (iconMono !== m) {
                    iconMono = m;
                    rebindSlots();
                  }
                },
              }),
            },
            CodeArtsCard,
          ),
        );
        if (typeof dMain === 'function') disposers.push(dMain);
      } catch {}

      try {
        const dRight = slots.inject('conversation.input.right', () =>
          slots.register(
            {
              name: 'conversation.input.right',
              id: 'dsh-connect-codearts-composer-credits',
              order: 7,
              locale: LOCALE_NS,
              inject: (injected: any) => ({
                position: 'composer',
                useProjection: injected?.useProjection,
                ...(settingsScope ? { settingsScope } : {}),
                onOpenSettings: openSettingsSection,
              }),
            },
            ComposerCreditsGate,
          ),
        );
        if (typeof dRight === 'function') disposers.push(dRight);
      } catch {}

      try {
        const dDock = slots.inject('conversation.composer.dock', () =>
          slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'dsh-connect-codearts-composer-dock',
              order: 14,
              locale: LOCALE_NS,
              inject: (injected: any) => ({
                position: 'dock',
                useProjection: injected?.useProjection,
                ...(settingsScope ? { settingsScope } : {}),
                onOpenSettings: openSettingsSection,
              }),
            },
            ComposerCreditsGate,
          ),
        );
        if (typeof dDock === 'function') disposers.push(dDock);
      } catch {}

      try {
        const spec = slots?.spec?.('conversation.input.model.label');
        if (!spec || spec.kind === 'keyed') {
          const dLabel = slots.inject('conversation.input.model.label', () =>
            slots.register(
              {
                name: 'conversation.input.model.label',
                key: PROVIDER,
              },
              ModelLabel,
            ),
          );
          if (typeof dLabel === 'function') disposers.push(dLabel);
        }
      } catch {}

      syncSidebarRow();
    };

    const forms = softGet('configForms') as {
      whileServed?: (
        candidates: string[],
        cb: (served: Set<string>) => (() => void) | void,
      ) => () => void;
      get?: (ns: string) => { getSnapshot(): unknown; subscribe?: (fn: () => void) => () => void };
    } | undefined;

    if (typeof forms?.whileServed === 'function') {
      ctx.effect?.(() => forms.whileServed?.([SETTINGS_SECTION_ID, PROVIDER, LOCALE_NS], served => {
        const ns = [SETTINGS_SECTION_ID, PROVIDER, LOCALE_NS].find(c => served.has(c))
          ?? [...served].find(c => /codearts/i.test(c));
        settingsScope = ns === undefined ? undefined : forms.get?.(ns);
        rebindSlots();
        return () => {
          for (const d of disposers) {
            try { d(); } catch {}
          }
          disposers.length = 0;
          for (const d of panelDisposers) {
            try { d(); } catch {}
          }
          panelDisposers = [];
        };
      }), 'dsh-connect-codearts: settings scope');
    }

    rebindSlots();

    ctx.effect?.(() => () => {
      for (const d of disposers) {
        try { d(); } catch {}
      }
      disposers.length = 0;
      for (const d of panelDisposers) {
        try { d(); } catch {}
      }
      panelDisposers = [];
    });

    defaultSchedule(() => {
      void (async () => {
        try {
          const snap = await apiFetch<CodeArtsSnapshot>('/snapshot');
          const nextMono = snap.capabilities?.iconStyle === 'mono';
          const nextSide = snap.capabilities?.sidebarPanelEnabled === true;
          let changed = false;
          if (iconMono !== nextMono) {
            iconMono = nextMono;
            changed = true;
          }
          if (sidebarEnabled !== nextSide) {
            sidebarEnabled = nextSide;
            changed = true;
          }
          if (changed) rebindSlots();
        } catch {}
      })();
    }, 50);

    console.info('[dsh-connect-codearts] client slots registered');
  } catch (error) {
    console.error('[dsh-connect-codearts] client apply failed', error);
  }
}
