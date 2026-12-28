/**
 * Extensible Workspace Role Registry.
 * Only "Developer" is active right now — future roles (Student, Designer, Creator, etc.)
 * can simply be appended here and automatically surface in Signup, Settings, Navbar, and Hub.
 */
export const AVAILABLE_ROLES = [
  {
    id: 'developer',
    label: 'Developer',
    tagline: 'Code compiler, dev utilities, practical tips, and live tech news.',
  },
];

export function resolveUserRole(rawRole = '') {
  const normalized = String(rawRole || '').trim().toLowerCase();
  const match = AVAILABLE_ROLES.find(
    (r) => r.id === normalized || r.label.toLowerCase() === normalized
  );
  return match || AVAILABLE_ROLES[0];
}
