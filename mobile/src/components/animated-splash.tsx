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
/** Duração total da abertura (até sumir por completo). */
export const SPLASH_DURATION_MS = 1300;
/** Versão para quem pede menos movimento: sem pulso nem escala, só esmaecer. */
export const SPLASH_REDUCED_DURATION_MS = 700;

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
 * direto para a primeira tela em ~1,3 s.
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
    const animation = reduceMotion
      ? Animated.sequence([
          Animated.timing(word, { toValue: 1, duration: 150, ...native }),
          Animated.delay(SPLASH_REDUCED_DURATION_MS - 150 - 250),
          Animated.timing(fade, { toValue: 0, duration: 250, ...native }),
        ])
      : Animated.sequence([
          Animated.parallel([
            // Pulso âmbar percorrendo os quatro tatames (topo, direita, base, esquerda).
            Animated.stagger(
              70,
              bars.map((bar) =>
                Animated.sequence([
                  Animated.timing(bar, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), ...native }),
                  Animated.timing(bar, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), ...native }),
                ]),
              ),
            ),
            // "Encaixe": o símbolo cresce de leve e assenta no lugar.
            Animated.sequence([
              Animated.timing(scale, { toValue: 1.06, duration: 220, easing: Easing.out(Easing.cubic), ...native }),
              Animated.spring(scale, { toValue: 1, friction: 6, tension: 120, ...native }),
            ]),
            Animated.sequence([
              Animated.delay(180),
              Animated.timing(word, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), ...native }),
            ]),
          ]),
          Animated.delay(320),
          Animated.timing(fade, { toValue: 0, duration: 300, easing: Easing.in(Easing.quad), ...native }),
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
