import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  darkColors,
  layout,
  lightColors,
  palettes,
  radii,
  shadows,
  spacing,
  typography,
} from '@/theme/tokens';

const COLOR_PATTERN = /^(#[0-9a-f]{6}|rgba?\(|transparent$)/i;

describe('theme tokens', () => {
  it('keeps light and dark palettes in sync', () => {
    assert.deepEqual(Object.keys(lightColors).sort(), Object.keys(darkColors).sort());
    assert.deepEqual(Object.keys(palettes.light).sort(), Object.keys(palettes.dark).sort());
  });

  it('exposes the semantic tokens the screens rely on', () => {
    for (const colors of [lightColors, darkColors]) {
      for (const token of [
        'background',
        'foreground',
        'card',
        'muted',
        'mutedForeground',
        'primary',
        'primaryForeground',
        'secondary',
        'accent',
        'destructive',
        'border',
        'input',
        'ring',
        'selected',
        'chart1',
        'chart2',
        'chart3',
        'chart4',
        'chart5',
      ] as const) {
        assert.match(colors[token], COLOR_PATTERN, `${token} should be a color`);
      }
    }
  });

  it('maps the legacy starter aliases onto the reference tokens', () => {
    for (const colors of [lightColors, darkColors]) {
      assert.equal(colors.text, colors.foreground);
      assert.equal(colors.textSecondary, colors.mutedForeground);
      assert.equal(colors.backgroundElement, colors.muted);
      assert.equal(colors.backgroundSelected, colors.selected);
    }
  });

  it('keeps the reference radius and touch target', () => {
    // --radius: 0.625rem
    assert.equal(radii.lg, 10);
    assert.equal(layout.minTouchTarget, 44);
    assert.equal(layout.maxContentWidth, 960);
  });

  it('orders the typography scale from display to overline', () => {
    const scale = [
      typography.display,
      typography.title,
      typography.heading,
      typography.subheading,
      typography.body,
      typography.label,
      typography.caption,
      typography.overline,
    ];
    for (let index = 1; index < scale.length; index += 1) {
      assert.ok(
        scale[index - 1].fontSize > scale[index].fontSize,
        `expected ${scale[index - 1].fontSize} > ${scale[index].fontSize}`,
      );
    }
  });

  it('provides an ascending spacing scale and elevation presets', () => {
    const values = Object.values(spacing);
    for (let index = 1; index < values.length; index += 1) {
      assert.ok(values[index] > values[index - 1]);
    }
    assert.ok(shadows.sm.elevation < shadows.md.elevation);
    assert.ok(shadows.md.elevation < shadows.lg.elevation);
  });

  it('exposes the app-specific tokens from globals.css in both themes', () => {
    for (const colors of [lightColors, darkColors]) {
      for (const token of [
        'nav',
        'navForeground',
        'navBorder',
        'navActive',
        'app',
        'soft',
        'line',
        'lineStrong',
        'tint',
        'tintBorder',
        'done',
        'doneBorder',
        'doneForeground',
        'locked',
        'lockedForeground',
        'star',
        'starBorder',
        'wrong',
        'retry',
        'viewed',
        'questionAnswered',
        'questionSkipped',
      ] as const) {
        assert.match(colors[token], COLOR_PATTERN, `${token} should be a color`);
      }
    }
    // --nav aliases --background; the .dark block overrides it.
    assert.equal(lightColors.nav, lightColors.background);
    assert.equal(darkColors.nav, darkColors.background);
  });

  it('binds every typography token to a LINE Seed Sans face', () => {
    for (const [name, token] of Object.entries(typography)) {
      assert.match(
        token.fontFamily,
        /^LineSeedSans-(Thin|Regular|Bold|ExtraBold|Heavy)$/,
        `${name} should use LINE Seed Sans`,
      );
    }
  });
});
