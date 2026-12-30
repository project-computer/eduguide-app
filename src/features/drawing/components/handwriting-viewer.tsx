import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { fontFamilies } from '@/theme';

import type { Stroke } from '../format';
import type { PaperHandle } from '../paper-types';
import { Paper } from './paper';
import { ToolIcon } from './tool-icons';
import { ZoomButton } from './zoom-button';

export interface WorkPage {
  questionId: string;
  number: number;
  content: string;
  imageUrl?: string | null;
  choices: string[];
  strokes: readonly Stroke[];
  height?: number;
}

export interface HandwritingViewerProps {
  pages: readonly WorkPage[];
  openIndex: number | null;
  onOpen: (index: number | null) => void;
  kind?: 'work' | 'solution';
}

/**
 * Full-screen handwriting viewer modal (web handwriting-viewer.tsx).
 * Shows one read-only paper per page with zoom, previous/next and close.
 */
export function HandwritingViewer({
  pages,
  openIndex,
  onOpen,
  kind = 'work',
}: HandwritingViewerProps) {
  const { t } = useTranslation('answering');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const paperRef = useRef<PaperHandle>(null);
  const [zoom, setZoom] = useState(100);
  const page = openIndex === null ? undefined : pages[openIndex];

  const step = (by: number) => {
    if (openIndex === null) return;
    const target = openIndex + by;
    if (target < 0 || target >= pages.length) return;
    onOpen(target);
  };

  const close = () => onOpen(null);

  return (
    <Modal
      visible={page !== undefined}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={close}>
      <View
        testID={kind === 'work' ? 'handwriting-viewer' : 'solution-viewer'}
        style={[styles.root, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.header,
            {
              borderBottomColor: theme.navBorder,
              paddingTop: Math.max(insets.top, 8),
            },
          ]}>
          <Text numberOfLines={1} style={[styles.title, { color: theme.foreground }]}>
            {page
              ? t(kind === 'work' ? 'paper.reviewTitle' : 'paper.solutionTitle', {
                  n: page.number,
                })
              : ''}
            {page && kind === 'work' && page.strokes.length === 0 ? (
              <Text style={[styles.noInk, { color: theme.soft }]}>
                {' · '}
                {t('paper.noInk')}
              </Text>
            ) : null}
          </Text>
          <ZoomButton percent={zoom} onFit={() => paperRef.current?.fitWidth()} />
          <HeaderButton
            label={t('paper.previousPage')}
            testID="viewer-prev"
            disabled={openIndex === null || openIndex <= 0}
            onPress={() => step(-1)}>
            <ToolIcon name="chevronLeft" color={theme.foreground} size={20} />
          </HeaderButton>
          <HeaderButton
            label={t('paper.nextPage')}
            testID="viewer-next"
            disabled={openIndex === null || openIndex >= pages.length - 1}
            onPress={() => step(1)}>
            <ToolIcon name="chevronRight" color={theme.foreground} size={20} />
          </HeaderButton>
          <HeaderButton label={t('paper.close')} testID="viewer-close" onPress={close} padded>
            <ToolIcon name="close" color={theme.foreground} size={20} />
            <Text style={[styles.closeText, { color: theme.foreground }]}>
              {t('paper.close')}
            </Text>
          </HeaderButton>
        </View>
        {page ? (
          <Paper
            ref={paperRef}
            style={styles.paper}
            question={{
              id: page.questionId,
              content: page.content,
              imageUrl: page.imageUrl,
              choices: page.choices,
            }}
            strokes={page.strokes}
            storedHeight={page.height}
            readOnly
            pictureOnly={kind === 'solution'}
            onZoom={setZoom}
          />
        ) : null}
        <View style={{ height: insets.bottom }} />
      </View>
    </Modal>
  );
}

function HeaderButton({
  label,
  disabled = false,
  onPress,
  testID,
  padded = false,
  children,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
  padded?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.headerButton,
        padded && styles.headerButtonPadded,
        {
          borderColor: theme.border,
          opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
        },
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    lineHeight: 22,
  },
  noInk: {
    fontFamily: fontFamilies.regular,
    fontSize: 16,
    lineHeight: 22,
  },
  headerButton: {
    height: 44,
    minWidth: 44,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    flexShrink: 0,
  },
  headerButtonPadded: {
    paddingHorizontal: 14,
    gap: 6,
  },
  closeText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  paper: {
    flex: 1,
  },
});
