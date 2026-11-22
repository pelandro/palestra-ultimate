// Tema: scuro (predefinito), chiaro o automatico (segue il telefono).
export function applyTheme(theme = 'scuro') {
  const dark = theme === 'scuro' || (theme === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme = dark ? 'scuro' : 'chiaro';
  try { localStorage.setItem('pu-tema', theme); } catch { /* facoltativo */ }
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0E1116' : '#F4F6F8');
}
