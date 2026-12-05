import { type Href, router } from 'expo-router';
import { Pressable, type GestureResponderEvent, type PressableProps } from 'react-native';

/**
 * Pressable que navega para `href`. Use no lugar de `<Link asChild><Pressable style={fn}>`:
 * o Slot do Link junta os estilos espalhando objetos, e um estilo em função
 * (`({ pressed }) => [...]`) vira `{}`. A linha perdia o `flexDirection: 'row'` e a
 * seta descia para baixo do texto.
 */
export function PressableLink({ href, onPress, ...props }: PressableProps & { href: Href }) {
  return (
    <Pressable
      {...props}
      onPress={(e: GestureResponderEvent) => {
        onPress?.(e);
        router.push(href);
      }}
    />
  );
}
