/**
 * Semantic icon wrapper around expo-symbols: SF Symbols on iOS, Material
 * Symbols on Android and web. Screens ask for a meaning (`book`) instead of
 * platform-specific glyph names.
 */

import { SymbolView, type SymbolViewProps } from 'expo-symbols';

const ICONS = {
  arrowBack: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  arrowForward: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  assignment: { ios: 'list.bullet.clipboard.fill', android: 'assignment', web: 'assignment' },
  book: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronUp: { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' },
  document: { ios: 'doc.text.fill', android: 'description', web: 'description' },
  download: { ios: 'arrow.down.circle.fill', android: 'download', web: 'download' },
  error: { ios: 'exclamationmark.triangle.fill', android: 'error', web: 'error' },
  explore: { ios: 'safari.fill', android: 'explore', web: 'explore' },
  externalLink: {
    ios: 'arrow.up.right.square',
    android: 'open_in_new',
    web: 'open_in_new',
  },
  eye: { ios: 'eye.fill', android: 'visibility', web: 'visibility' },
  eyeOff: { ios: 'eye.slash.fill', android: 'visibility_off', web: 'visibility_off' },
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  inbox: { ios: 'tray.fill', android: 'inbox', web: 'inbox' },
  insights: { ios: 'chart.bar.fill', android: 'insights', web: 'insights' },
  library: { ios: 'books.vertical.fill', android: 'library_books', web: 'library_books' },
  link: { ios: 'link', android: 'link', web: 'link' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  logout: {
    ios: 'rectangle.portrait.and.arrow.right',
    android: 'logout',
    web: 'logout',
  },
  mail: { ios: 'envelope.fill', android: 'mail', web: 'mail' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  play: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  quiz: { ios: 'questionmark.circle.fill', android: 'quiz', web: 'quiz' },
  school: { ios: 'graduationcap.fill', android: 'school', web: 'school' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
  timer: { ios: 'clock.fill', android: 'timer', web: 'timer' },
  trophy: { ios: 'trophy.fill', android: 'trophy', web: 'trophy' },
  video: { ios: 'play.rectangle.fill', android: 'video_library', web: 'video_library' },
} satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export type IconProps = Omit<SymbolViewProps, 'name'> & {
  name: IconName;
};

export const Icon = ({ name, size = 20, ...rest }: IconProps) => (
  <SymbolView name={ICONS[name]} size={size} {...rest} />
);
