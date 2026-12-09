'use client';

import {
  coordinatePairProblem,
  roundCoordinate,
  type LocationSource,
  type MapProviderStatusDto,
} from '@bossone/shared';
import { useEffect, useState } from 'react';
import { Alert, Button, Icon } from '@/components/ui';
import { apiFetch } from '@/lib/api';

export interface PinValue {
  latitude?: number;
  longitude?: number;
  locationSource?: LocationSource;
  /** Opaque provider reference, set only when a provider picker supplied the pin. */
  googlePlaceId?: string;
  /** One-line address as confirmed, when a provider supplied one. */
  formattedAddress?: string;
}

/**
 * The single integration boundary for a map location picker.
 *
 * Today: the customer can attach a pin from their device's own GPS, or type the
 * address with no pin at all. There is no decorative map and no fake search box -
 * nothing on screen implies a map is working when no provider is configured.
 *
 * At pre-deployment, when `/location/provider` reports a configured provider with
 * the `autocomplete` capability, this component renders the provider's search and
 * draggable-pin UI in the slot marked below. Everything around it - the address
 * form, checkout, validation, the saved-address shape - stays exactly as it is,
 * because the component's contract with its parent is only `PinValue`.
 *
 * Integration checklist for that change lives in
 * apps/api/src/modules/location/providers/README.md.
 */
export function LocationPicker({
  value,
  onChange,
  disabled,
  /** Shown next to the pin so the customer knows a pin is never required. */
  optionalHint = 'A map pin is optional. Your typed address is what we deliver to.',
}: {
  value: PinValue;
  onChange: (pin: PinValue) => void;
  disabled?: boolean;
  optionalHint?: string;
}) {
  const [provider, setProvider] = useState<MapProviderStatusDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Whether a provider exists is a server fact, so the UI never guesses.
  useEffect(() => {
    let cancelled = false;
    apiFetch<MapProviderStatusDto>('/location/provider')
      .then((p) => !cancelled && setProvider(p))
      .catch(() => !cancelled && setProvider({ provider: null, configured: false, capabilities: [], clientKey: null }));
    return () => {
      cancelled = true;
    };
  }, []);

  const hasPin = value.latitude !== undefined && value.longitude !== undefined;

  function useDeviceLocation() {
    setError(null);
    if (!navigator.geolocation) {
      setError('This browser cannot read your location. Please carry on without a pin.');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const pin: PinValue = {
          latitude: roundCoordinate(pos.coords.latitude),
          longitude: roundCoordinate(pos.coords.longitude),
          locationSource: 'DEVICE_GPS',
        };
        const problem = coordinatePairProblem(pin.latitude, pin.longitude);
        if (problem) {
          setError(problem);
          return;
        }
        onChange(pin);
      },
      () => {
        setBusy(false);
        setError('We could not read your location. Allow location access, or carry on without a pin.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function clearPin() {
    setError(null);
    // Both coordinates go together: a half pin is never sent.
    onChange({ latitude: undefined, longitude: undefined, locationSource: undefined, googlePlaceId: undefined });
  }

  return (
    <div className="space-y-2">
      {/*
        PROVIDER PICKER SLOT - intentionally empty until a provider is configured.
        When provider?.configured && provider.capabilities.includes('autocomplete'),
        render the provider's address search and draggable pin here and call
        onChange({ latitude, longitude, locationSource: 'MANUAL' | 'GEOCODED',
                   googlePlaceId, formattedAddress }).
      */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="secondary"
          icon="my_location"
          disabled={disabled}
          loading={busy}
          onClick={useDeviceLocation}
        >
          Use my current location
        </Button>
        {hasPin && (
          <Button type="button" variant="ghost" icon="close" disabled={disabled} onClick={clearPin}>
            Remove pin
          </Button>
        )}
        <span className="text-body-sm text-on-surface-variant tabular">
          {hasPin ? `Pin: ${value.latitude}, ${value.longitude}` : 'No map pin yet'}
        </span>
      </div>
      <p className="text-body-sm text-on-surface-variant">{optionalHint}</p>
      {error && <Alert tone="warning">{error}</Alert>}
      {provider && !provider.configured && (
        <p className="flex items-start gap-1 text-body-sm text-on-surface-variant">
          <Icon name="info" className="!text-[14px]" />
          Map search is not switched on yet. Type the address and, if you are at the salon, attach a pin from
          your device.
        </p>
      )}
    </div>
  );
}
