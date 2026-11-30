export interface SettingsNavigationApi {
  open?(options?: { sectionId?: string; tab?: string; section?: string }): void;
  navigate?(target: string): void;
  openSettings?(sectionId?: string): void;
}

export interface SettingsStoreApi {
  openSection?(sectionId: string): void;
  setActiveSection?(sectionId: string): void;
  selectSection?(sectionId: string): void;
}

function tryClickSettingsNav(labelText: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const nodes = Array.from(document.querySelectorAll('button, a, [role="tab"], [role="menuitem"], li'));
    for (const node of nodes) {
      const text = (node.textContent ?? '').trim();
      if (text === labelText || text.includes(labelText)) {
        if (node instanceof HTMLElement) {
          node.click();
          return true;
        }
      }
    }
  } catch {}
  return false;
}

export function openCodeArtsSettingsSection(options: {
  sectionId: string;
  label: () => string;
  get: (serviceName: string) => unknown;
  onGiveUp?: () => void;
}): boolean {
  const { sectionId, label, get, onGiveUp } = options;
  const settingsNav = get('settingsNavigation') as SettingsNavigationApi | undefined;
  if (settingsNav) {
    try {
      if (typeof settingsNav.open === 'function') {
        settingsNav.open({ sectionId, section: sectionId });
        return true;
      }
      if (typeof settingsNav.openSettings === 'function') {
        settingsNav.openSettings(sectionId);
        return true;
      }
      if (typeof settingsNav.navigate === 'function') {
        settingsNav.navigate(sectionId);
        return true;
      }
    } catch {}
  }
  const settingsUi = get('settingsUi') as SettingsStoreApi | undefined;
  if (settingsUi) {
    try {
      const fn = settingsUi.openSection ?? settingsUi.setActiveSection ?? settingsUi.selectSection;
      if (typeof fn === 'function') {
        fn(sectionId);
        return true;
      }
    } catch {}
  }
  if (tryClickSettingsNav(label())) return true;
  if (onGiveUp) {
    try {
      onGiveUp();
      return true;
    } catch {}
  }
  return false;
}
