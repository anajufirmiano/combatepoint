import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import type { LatLng } from '@/api/types';

/** Centro padrão quando o usuário não libera a localização (Rio de Janeiro). */
export const FALLBACK_LOCATION: LatLng = { lat: -22.9519, lng: -43.184 };

type State = { location: LatLng; granted: boolean; ready: boolean };

export function useCurrentLocation(fallback: LatLng = FALLBACK_LOCATION): State {
  const [state, setState] = useState<State>({ location: fallback, granted: false, ready: false });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) setState((s) => ({ ...s, ready: true }));
          return;
        }
        const last = await Location.getLastKnownPositionAsync();
        if (last && !cancelled) {
          setState({
            location: { lat: last.coords.latitude, lng: last.coords.longitude },
            granted: true,
            ready: true,
          });
        }
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelled) {
          setState({
            location: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            granted: true,
            ready: true,
          });
        }
      } catch {
        if (!cancelled) setState((s) => ({ ...s, ready: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
