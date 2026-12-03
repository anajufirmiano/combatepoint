import { useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { APP_NAME, TATAME_BARS, TatameMark } from '@/components/logo';
import { Text } from '@/components/text';
import { colors, fonts } from '@/lib/theme';

/**
 * Tamanho do símbolo na abertura. Tem de ser igual ao `imageWidth` do plugin
 * expo-splash-screen em app.json: assim o primeiro quadro em React Native fica
 * idêntico à splash nativa e a troca é invisível.
 */
export const SPLASH_MARK_SIZE = 120;
/** Duração total da abertura (até sumir por completo): 5,5 s. */
export const SPLASH_DURATION_MS = 5500;

/**
 * Linha do tempo da abertura, em ms. A soma dá SPLASH_DURATION_MS.
 * - intro: pulso âmbar rápido nas barras, "encaixe" do símbolo e o nome surgindo;
 * - trace: cada passada lenta do brilho âmbar pelos quatro tatames (respiração);
 * - hold: símbolo e nome parados, já completos, antes de sumir;
 * - fadeOut: esmaece direto para a primeira tela.
 */
export const SPLASH_TIMELINE = {
  intro: 650,
  trace: 2120,
  traces: 2,
  fadeOut: 300,
  get hold() {
    return SPLASH_DURATION_MS - this.intro - this.trace * this.traces - this.fadeOut;
  },
};

/** Com "reduzir movimento": mesmo tempo na tela, sem pulso nem escala. */
export const SPLASH_REDUCED_TIMELINE = {
  wordIn: 150,
  fadeOut: 300,
  get hold() {
    return SPLASH_DURATION_MS - this.wordIn - this.fadeOut;
  },
};

const WORD_GAP = 28;
const WORD_WIDTH = 320;

function amberBar(d: string, size: number) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96">
      <Path d={d} fill={colors.primary} />
    </Svg>
  );
}

/**
 * Abertura animada: começa exatamente como a splash nativa (fundo #071113 e o
 * símbolo Tatame no centro), as quatro barras pulsam em âmbar em giro horário
 * enquanto o símbolo "encaixa", o nome CombatePoint surge embaixo e tudo esmaece
 * direto para a primeira tela em 5,5 s.
 *
 * `onReady` roda quando a camada já está desenhada (é onde a splash nativa é
 * escondida); `onFinish` roda no fim, para o layout desmontar a camada.
 */
export function AnimatedSplash({
  onReady,
  onFinish,
}: {
  onReady?: () => unknown;
  onFinish: () => void;
}) {
  // Valores animados criados uma vez (useState com inicializador: estável e
  // permitido pelo React Compiler, ao contrário de ler ref.current no render).
  const [bars] = useState(() => TATAME_BARS.map(() => new Animated.Value(0)));
  const [scale] = useState(() => new Animated.Value(1));
  const [word] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const started = useRef(false);

  const start = async () => {
    if (started.current) return;
    started.current = true;
    const [, reduceMotion] = await Promise.all([
      Promise.resolve(onReady?.()).catch(() => undefined),
      AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
    ]);

    const native = { useNativeDriver: true } as const;
    const T = SPLASH_TIMELINE;
    const R = SPLASH_REDUCED_TIMELINE;

    // Brilho âmbar percorrendo os quatro tatames (topo, direita, base, esquerda).
    const trace = (gap: number, up: number, down: number) =>
      Animated.stagger(
        gap,
        bars.map((bar) =>
          Animated.sequence([
            Animated.timing(bar, { toValue: 1, duration: up, easing: Easing.out(Easing.quad), ...native }),
            Animated.timing(bar, { toValue: 0, duration: down, easing: Easing.inOut(Easing.quad), ...native }),
          ]),
        ),
      );
    // Passada lenta: pausa de 700 ms e o brilho dá a volta em 1,42 s (140 × 3 + 400 + 600).
    const slowTrace = () => Animated.sequence([Animated.delay(700), trace(140, 400, 600)]);

    const animation = reduceMotion
      ? Animated.sequence([
          Animated.timing(word, { toValue: 1, duration: R.wordIn, ...native }),
          Animated.delay(R.hold),
          Animated.timing(fade, { toValue: 0, duration: R.fadeOut, ...native }),
        ])
      : Animated.sequence([
          // Abertura (650 ms): pulso rápido, "encaixe" e o nome surgindo.
          Animated.parallel([
            trace(70, 180, 260),
            Animated.sequence([
              Animated.timing(scale, { toValue: 1.06, duration: 220, easing: Easing.out(Easing.cubic), ...native }),
              Animated.timing(scale, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), ...native }),
            ]),
            Animated.sequence([
              Animated.delay(180),
              Animated.timing(word, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), ...native }),
            ]),
          ]),
          // Respiração: o brilho âmbar passa devagar mais duas vezes.
          ...Array.from({ length: T.traces }, slowTrace),
          Animated.delay(T.hold),
          Animated.timing(fade, { toValue: 0, duration: T.fadeOut, easing: Easing.in(Easing.quad), ...native }),
        ]);

    animation.start(() => onFinish());
  };

  const size = SPLASH_MARK_SIZE;
  const wordShift = word.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View
      testID="animated-splash"
      onLayout={start}
      accessible
      accessibilityLabel={APP_NAME}
      style={[StyleSheet.absoluteFill, styles.overlay, { opacity: fade }]}>
      <Animated.View style={{ width: size, height: size, transform: [{ scale }] }}>
        <TatameMark size={size} />
        {TATAME_BARS.map((d, i) => (
          <Animated.View
            key={d}
            testID={`splash-bar-${i}`}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: bars[i] }]}>
            {amberBar(d, size)}
          </Animated.View>
        ))}
      </Animated.View>
      <View pointerEvents="none" style={[styles.wordSlot, { top: '50%', marginTop: size / 2 + WORD_GAP }]}>
        <Animated.View style={{ opacity: word, transform: [{ translateY: wordShift }] }}>
          <Text style={styles.word} numberOfLines={1}>
            {APP_NAME}
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  wordSlot: {
    position: 'absolute',
    width: WORD_WIDTH,
    left: '50%',
    marginLeft: -WORD_WIDTH / 2,
    alignItems: 'center',
  },
  word: {
    fontFamily: fonts.display,
    fontSize: 30,
    letterSpacing: -0.6,
    color: colors.textPrimary,
  },
});
