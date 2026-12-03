import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AccessibilityInfo, Animated } from 'react-native';

import {
  AnimatedSplash,
  SPLASH_DURATION_MS,
  SPLASH_MARK_SIZE,
  SPLASH_REDUCED_DURATION_MS,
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

  it('esconde a splash nativa só depois de desenhar, pulsa as barras e termina', async () => {
    const stagger = jest.spyOn(Animated, 'stagger');
    const spring = jest.spyOn(Animated, 'spring');
    const { onReady, onFinish } = await startSplash(false);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(stagger).toHaveBeenCalledWith(70, expect.any(Array));
    expect(stagger.mock.calls[0][1]).toHaveLength(4);
    expect(spring).toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_DURATION_MS + 500);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('com "reduzir movimento" não pulsa nem escala, só esmaece', async () => {
    const stagger = jest.spyOn(Animated, 'stagger');
    const spring = jest.spyOn(Animated, 'spring');
    const { onFinish } = await startSplash(true);
    expect(stagger).not.toHaveBeenCalled();
    expect(spring).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(SPLASH_REDUCED_DURATION_MS + 500);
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
