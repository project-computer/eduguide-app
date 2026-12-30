export {
  newStrokeId,
  type PaperHandle,
  type PaperQuestion,
  type PaperTool,
  type Stroke,
} from './paper-types';

export {
  BACKUP_DELAY_MS,
  BACKUP_READ_LIMIT_MS,
  DEFAULT_HEIGHT,
  MAX_WAIT_MS,
  PAGE_WIDTH,
  SAVE_DELAY_MS,
  HandwritingBook,
  type HandwritingApi,
  type PageView,
  type SaveStatus,
  type StoredPage,
} from './handwriting-book';

export {
  UNSENT_FORGET_AFTER_MS,
  UNSENT_KEY_PREFIX,
  createUnsentPages,
  parseUnsentRows,
  removeUnsentRow,
  rowsToPages,
  unsentKey,
  unsentPagesOf,
  upsertUnsentRow,
  type UnsentPage,
  type UnsentPageRow,
  type UnsentPages,
  type UnsentPagesStorage,
} from './unsent-pages';

export {
  BASE_WIDTH,
  COMPACT_MIN_GAP,
  DEFAULT_SLOTS,
  ERASER_RADIUS,
  INK_PALETTE,
  INK_SLOTS_KEY,
  inkSegments,
  inkShape,
  loadInkSlots,
  mid,
  paperHeight,
  parseInkSlots,
  prepare,
  pressureFor,
  saveInkSlots,
  touches,
  widthFor,
  type InkPoint,
  type InkSegment,
  type InkShape,
  type InkSlotsStorage,
  type PreparedInk,
} from './ink';

export { useHandwritingBook, usePageView, useSaveStatus } from './hooks';

export { Paper, type PaperProps } from './components/paper';
export { PaperDesk, type PaperDeskProps } from './components/paper-desk';
export {
  HandwritingViewer,
  type HandwritingViewerProps,
  type WorkPage,
} from './components/handwriting-viewer';
export { ZoomButton } from './components/zoom-button';
export { ToolIcon, type ToolIconName } from './components/tool-icons';
