# Mapping providers

Empty on purpose. BOSSONE calls no mapping API yet.

To add Google Maps Platform at pre-deployment:

1. Create `google-maps.provider.ts` implementing `MapProvider`
   (`../interfaces/map-provider.interface.ts`). Declare only the capabilities
   actually enabled in the Google Cloud project.
2. Bind it in `../location.module.ts`:

   ```ts
   providers: [
     {
       provide: MAP_PROVIDER,
       inject: [LocationConfigService],
       useFactory: (config: LocationConfigService) =>
         config.providerKey === 'google' && config.serverKey
           ? new GoogleMapsProvider(config.serverKey)
           : null,
     },
   ]
   ```
3. Set `MAPS_PROVIDER=google`, `MAPS_SERVER_KEY=...` (server-side, IP restricted)
   and `MAPS_CLIENT_KEY=...` (browser/SDK, referrer and bundle-id restricted).

Rules that must hold for any provider:

- `MAPS_SERVER_KEY` is never returned by an endpoint and never reaches a client.
- Raw provider responses are not persisted. Only the coordinates a customer or a
  staff member confirmed, plus the opaque `googlePlaceId`, are stored.
- A provider that cannot answer throws. It never returns an invented result.
