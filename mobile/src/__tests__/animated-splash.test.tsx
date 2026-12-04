import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AccessibilityInfo, Animated } from 'react-native';

import {
  AnimatedSplash,
  SPLASH_DURATION_MS,
  SPLASH_MARK_SIZE,
  SPLASH_REDUCED_TIMELINE,
  SPLASH_TIMELINE,
} from '@/components/animated-splash';

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } };

async function startSplash(reduceMotion: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  const onReady = jest.fn(() => Promise.resolve(true));
  const onFinish = jest.fn();
  await render(<AnimatedSplash onReady={onReady} onFinish={onFinish} />);
  await act(async () => {
    fireEvent(screen.getByTestId('animated-splash'), 'layout', layout);
  });
  return { onReady, onFinish };
}

describe('abertura animada', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('mostra o símbolo Tatame e o nome CombatePoint', async () => {
    await startSplash(false);
    expect(screen.getByLabelText('CombatePoint')).toBeTruthy();
    expect(screen.getByText('CombatePoint', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getAllByTestId(/splash-bar-/, { includeHiddenElements: true })).toHaveLength(4);
  });

  it('a linha do tempo soma 6,5 s, com e sem "reduzir movimento"', () => {
    expect(SPLASH_DURATION_MS).toBe(6500);
    const T = SPLASH_TIMELINE;
    expect(T.intro + T.trace * T.traces + T.hold + T.fadeOut).toBe(6500);
    expect(T.hold).toBeGreaterThan(0);
    const R = SPLASH_REDUCED_TIMELINE;
    expect(R.wordIn + R.hold + R.fadeOut).toBe(6500);
  });

  it('esconde a splash nativa só depois de desenhar, pulsa as barras e segura 6,5 s', async () => {
    const stagger = jest.spyOn(Animated, 'stagger');
    const delay = jest.spyOn(Animated, 'delay');
    const { onReady, onFinish } = await startSplash(false);
    expect(onReady).toHaveBeenCalledTimes(1);
    // 1 pulso rápido na abertura + 2 passadas lentas, sempre pelas 4 barras
    expect(stagger).toHaveBeenCalledTimes(1 + SPLASH_TIMELINE.traces);
    expect(stagger.mock.calls[0]).toEqual([70, expect.any(Array)]);
    stagger.mock.calls.forEach((call) => expect(call[1]).toHaveLength(4));
    expect(delay).toHaveBeenCalledWith(SPLASH_TIMELINE.hold);
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_DURATION_MS + 500);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('com "reduzir movimento" não pulsa nem escala, só mostra e esmaece', async () => {
    const stagger = jest.spyOn(Animated, 'stagger');
    const delay = jest.spyOn(Animated, 'delay');
    const { onFinish } = await startSplash(true);
    expect(stagger).not.toHaveBeenCalled();
    expect(delay).toHaveBeenCalledWith(SPLASH_REDUCED_TIMELINE.hold);
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_DURATION_MS + 500);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('o símbolo tem o mesmo tamanho da splash nativa (imageWidth do app.json)', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '..', '..', 'app.json'), 'utf8'));
    const plugin = app.expo.plugins.find(
      (p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen',
    );
    expect(plugin[1].imageWidth).toBe(SPLASH_MARK_SIZE);
    expect(plugin[1].backgroundColor).toBe('#071113');
    expect(app.expo.android.adaptiveIcon.backgroundColor).toBe('#071113');
  });
});

/** Lê largura, altura e tipo de cor do cabeçalho IHDR de um PNG. */
function pngInfo(name: string) {
  const buf = readFileSync(join(__dirname, '..', '..', 'assets', 'images', name));
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] };
}

describe('ícones e splash para as lojas', () => {
  it('ícone principal 1024x1024 sem transparência (App Store)', () => {
    // colorType 2 = RGB (sem canal alfa); 6 = RGBA
    expect(pngInfo('icon.png')).toEqual({ width: 1024, height: 1024, colorType: 2 });
  });

  it.each([
    'android-icon-foreground.png',
    'android-icon-background.png',
    'android-icon-monochrome.png',
    'splash-icon.png',
  ])('%s é 1024x1024', (name) => {
    const { width, height } = pngInfo(name);
    expect([width, height]).toEqual([1024, 1024]);
  });
});
