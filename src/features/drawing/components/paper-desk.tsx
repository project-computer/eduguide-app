import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { fontFamilies, radii, shadows, spacing } from '@/theme';

import type { Stroke } from '../format';
import type { HandwritingBook, SaveStatus } from '../handwriting-book';
import { usePageView, useSaveStatus } from '../hooks';
import { DEFAULT_SLOTS, INK_PALETTE, loadInkSlots, saveInkSlots } from '../ink';
import type { PaperHandle, PaperQuestion, PaperTool } from '../paper-types';
import { Paper } from './paper';
import { ToolIcon } from './tool-icons';
import { ZoomButton } from './zoom-button';

export interface PaperDeskProps {
  book: HandwritingBook;
  question: PaperQuestion;
  framed?: boolean;
  answersNotSaved?: boolean;
}

const TOOLBAR_HEIGHT = 52;

/**
 * Scratchpad toolbar + paper, ported from the web client's paper-desk.tsx.
 * Fills its parent (flex: 1); place it inside a flex column with a bounded
 * height and disable outer scrolling while the student is drawing.
 */
function PaperDeskComponent({
  book,
  question,
  framed = false,
  answersNotSaved = false,
}: PaperDeskProps) {
  const { t } = useTranslation('answering');
  const { t: tMobile } = useTranslation('mobileDrawing');
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const paperStatus = useSaveStatus(book);
  const saveStatus: SaveStatus =
    answersNotSaved && paperStatus !== 'closed' ? 'error' : paperStatus;
  const { strokes, canUndo, canRedo, height } = usePageView(book, question.id);
  const paperRef = useRef<PaperHandle>(null);
  const [zoom, setZoom] = useState(100);
  const [tool, setTool] = useState<PaperTool>('pen');
  const [slots, setSlots] = useState<string[]>(() => [...DEFAULT_SLOTS]);
  const slotsTouched = useRef(false);
  const [slot, setSlot] = useState(0);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadInkSlots().then((saved) => {
      if (alive && !slotsTouched.current) setSlots(saved);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Push any pending save when leaving the question or unmounting (same as web).
  useEffect(
    () => () => {
      void book.flush();
    },
    [book, question.id],
  );

  const tapSlot = (index: number) => {
    if (index === slot && tool === 'pen') {
      setPalette((open) => !open);
      return;
    }
    setSlot(index);
    setTool('pen');
    setPalette(false);
  };

  const pickColor = (hex: string) => {
    slotsTouched.current = true;
    const next = slots.map((colour, index) => (index === slot ? hex : colour));
    setSlots(next);
    saveInkSlots(next);
    setPalette(false);
  };

  const paletteWidth = Math.min(300, Math.max(232, windowWidth - 24));
  const paletteLeft = Math.max(12, Math.min(70, windowWidth - 12 - paletteWidth));
  const color = slots[slot] ?? DEFAULT_SLOTS[0];
  const handleChange = useCallback(
    (next: Stroke[]) => book.commit(question.id, next),
    [book, question.id],
  );
  const handleUndo = useCallback(() => book.undo(question.id), [book, question.id]);
  const handleHeight = useCallback(
    (id: string, height: number) => book.setHeight(id, height),
    [book],
  );

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.toolbarWrap,
          {
            backgroundColor: theme.nav,
            borderColor: theme.line,
            borderBottomWidth: 1,
            borderTopWidth: framed ? 0 : 1,
          },
        ]}>
        <View
          accessibilityRole="toolbar"
          accessibilityLabel={t('paper.tools')}
          testID="paper-toolbar"
          style={styles.toolbar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            style={styles.toolsScroll}
            contentContainerStyle={styles.tools}>
            <ToolButton
              label={t('paper.pen')}
              testID="paper-pen"
              active={tool === 'pen'}
              onPress={() => setTool('pen')}>
              <ToolIcon name="pen" color={theme.foreground} />
            </ToolButton>
            <ToolButton
              label={t('paper.eraser')}
              testID="paper-eraser"
              active={tool === 'eraser'}
              onPress={() => {
                setTool('eraser');
                setPalette(false);
              }}>
              <ToolIcon name="eraser" color={theme.foreground} />
            </ToolButton>
            <Divider color={theme.line} />
            {slots.map((hex, index) => (
              <Pressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={t('paper.slot', { n: index + 1 })}
                accessibilityState={{ selected: index === slot }}
                onPress={() => tapSlot(index)}
                testID="ink-slot"
                style={styles.slotButton}>
                <InkDot
                  color={hex}
                  size={26}
                  ring={index === slot ? hex : null}
                  background={theme.nav}
                />
              </Pressable>
            ))}
            <Divider color={theme.line} />
            <ToolButton
              label={t('paper.undo')}
              testID="paper-undo"
              disabled={!canUndo}
              onPress={() => book.undo(question.id)}>
              <ToolIcon name="undo" color={theme.foreground} />
            </ToolButton>
            <ToolButton
              label={t('paper.redo')}
              testID="paper-redo"
              disabled={!canRedo}
              onPress={() => book.redo(question.id)}>
              <ToolIcon name="redo" color={theme.foreground} />
            </ToolButton>
            <ZoomButton percent={zoom} onFit={() => paperRef.current?.fitWidth()} />
          </ScrollView>
          <SaveBadge status={saveStatus} />
        </View>
      </View>

      <View
        style={[
          styles.paperWrap,
          { backgroundColor: theme.card },
          framed
            ? styles.paperFramed
            : [styles.paperCard, { borderColor: theme.line }],
        ]}>
        <Paper
          ref={paperRef}
          style={styles.paper}
          question={question}
          strokes={strokes}
          storedHeight={height}
          tool={tool}
          color={color}
          onZoom={setZoom}
          onChange={handleChange}
          onUndo={handleUndo}
          onHeight={handleHeight}
        />
        <Text
          pointerEvents="none"
          testID="paper-hint"
          style={[styles.hint, { color: theme.mutedForeground }]}>
          {tMobile('hint')}
        </Text>
      </View>

      {palette ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPalette(false)}
            accessibilityRole="button"
            accessibilityLabel={t('paper.close')}
            testID="ink-palette-scrim"
          />
          <View
            testID="ink-palette"
            style={[
              styles.palette,
              shadows.lg,
              {
                top: TOOLBAR_HEIGHT + 4,
                left: paletteLeft,
                width: paletteWidth,
                backgroundColor: theme.popover,
                borderColor: theme.line,
              },
            ]}>
            <Text style={[styles.paletteTitle, { color: theme.foreground }]}>
              {t('paper.changeSlot', { n: slot + 1 })}
            </Text>
            <View style={styles.paletteGrid}>
              {INK_PALETTE.map((hex) => {
                const selected = hex === slots[slot];
                return (
                  <Pressable
                    key={hex}
                    accessibilityRole="button"
                    accessibilityLabel={t(`paper.colors.${hex.slice(1)}` as 'paper.colors.111827')}
                    accessibilityState={{ selected }}
                    onPress={() => pickColor(hex)}
                    testID="ink-choice"
                    style={styles.choiceButton}>
                    <InkDot
                      color={hex}
                      size={30}
                      ring={selected ? theme.foreground : null}
                      background={theme.popover}
                    />
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('paper.close')}
              onPress={() => setPalette(false)}
              style={[styles.paletteClose, { borderColor: theme.line, backgroundColor: theme.card }]}>
              <Text style={[styles.paletteCloseText, { color: theme.foreground }]}>
                {t('paper.close')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export const PaperDesk = memo(PaperDeskComponent);

function InkDot({
  color,
  size,
  ring,
  background,
}: {
  color: string;
  size: number;
  ring: string | null;
  background: string;
}) {
  const outer = size + 8;
  return (
    <View
      pointerEvents="none"
      style={{
        width: outer,
        height: outer,
        borderRadius: outer / 2,
        borderWidth: 2,
        borderColor: ring ?? 'transparent',
        backgroundColor: ring ? background : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

function Divider({ color }: { color: string }) {
  return <View style={[styles.divider, { backgroundColor: color }]} />;
}

function ToolButton({
  label,
  active,
  disabled = false,
  onPress,
  testID,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(active), disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.toolButton,
        active && { backgroundColor: theme.tint },
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}>
      {children}
    </Pressable>
  );
}

function SaveBadge({ status }: { status: SaveStatus }) {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  const color =
    status === 'error'
      ? theme.destructive
      : status === 'saved'
        ? theme.doneForeground
        : theme.mutedForeground;
  const busy = status === 'saving' || status === 'loading';
  const label = t(`paper.save.${status}`);
  return (
    <View
      testID="paper-save"
      accessibilityRole="text"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={styles.saveBadge}>
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <ToolIcon name={status === 'saved' ? 'check' : 'cloudOff'} color={color} size={16} />
      )}
      <Text numberOfLines={2} style={[styles.saveText, { color }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  toolbarWrap: {
    zIndex: 2,
    elevation: 2,
  },
  toolbar: {
    height: TOOLBAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  toolsScroll: {
    flex: 1,
  },
  tools: {
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  toolButton: {
    width: 44,
    height: 44,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  slotButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 26,
    marginHorizontal: 5,
    flexShrink: 0,
  },
  disabled: {
    opacity: 0.3,
  },
  pressed: {
    opacity: 0.6,
  },
  saveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 4,
    paddingRight: 10,
    maxWidth: 112,
    flexShrink: 1,
  },
  saveText: {
    fontFamily: fontFamilies.regular,
    fontSize: 11,
    lineHeight: 14,
    flexShrink: 1,
  },
  paperWrap: {
    flex: 1,
    overflow: 'hidden',
  },
  paperCard: {
    marginHorizontal: 12,
    marginVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  paperFramed: {
    borderRadius: 0,
    margin: 0,
  },
  paper: {
    flex: 1,
  },
  hint: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  palette: {
    position: 'absolute',
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  paletteTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    lineHeight: 20,
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  choiceButton: {
    width: '16.666%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteClose: {
    height: 44,
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paletteCloseText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
  },
});
